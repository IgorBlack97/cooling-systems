import { afterAll, afterEach, beforeEach, expect, test, vi } from "vitest";
import { listCards } from "@/modules/notifications/data/cards";
import { getSender } from "@/modules/notifications/data/sender";
import { createSender } from "@/modules/notifications/worker/loop";
import { getPool } from "@/shared/db";
import { fakeTelegram } from "./fake-telegram";
import { makeOrder, resetDatabase } from "./fixtures";

const CHAT = "-100000";
let telegram: Awaited<ReturnType<typeof fakeTelegram>>;

beforeEach(async () => {
  await resetDatabase();
  telegram = await fakeTelegram();
  vi.stubEnv("TELEGRAM_API_URL", telegram.url);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(async () => {
  await telegram.close();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
afterAll(async () => {
  await getPool().end();
});

const start = (chatId = CHAT, token = "test-token") => createSender(token, chatId);
// Ticks until there is nothing left to do; returns the pauses that were asked for.
async function drain(tick: () => Promise<number | null>) {
  const pauses: number[] = [];
  for (let i = 0; i < 20; i++) {
    const pause = await tick();
    if (pause === null || pause === 5_000) return pauses;
    pauses.push(pause);
  }
  throw new Error("The sender never became idle");
}
const sends = () =>
  telegram.requests
    .filter((request) => request.method === "sendMessage")
    .map(({ body }) => [Number(String(body.text).match(/№(\d+)/)![1]), body.disable_notification]);

test("fills in quietly from the oldest, a newer order first and with sound (AC-07, AC-01b)", async () => {
  const first = await makeOrder();
  const second = await makeOrder({ status: "done" });
  await makeOrder({ deleted_at: new Date() });
  const tick = start();

  expect(await tick()).toBe(3_000);
  await tick();
  const fresh = await makeOrder();
  const pauses = await drain(tick);

  expect(sends()).toEqual([
    [first, true],
    [fresh, false],
    [second, true],
  ]);
  expect(telegram.requests[0].method).toBe("getChat");
  expect(pauses.every((pause) => pause >= 3_000)).toBe(true);
});

test("continues after a restart without repeating cards or moving the border", async () => {
  await makeOrder();
  await makeOrder();
  const tick = start();
  await tick();
  await tick();
  const fresh = await makeOrder();

  await drain(start());

  expect(sends()).toHaveLength(3);
  expect(sends()[1]).toEqual([fresh, false]);
});

test("after being switched off updates old cards and sends missed ones quietly (AC-12b)", async () => {
  const old = await makeOrder();
  await drain(start());
  expect(await start("", "")()).toBeNull();
  expect((await getSender()).state).toBe("off");
  const missed = await makeOrder();
  await getPool().query("UPDATE orders SET ttn = 'TEST-2' WHERE id = ?", [old]);
  telegram.requests.length = 0;

  await drain(start());

  expect(sends()).toEqual([[missed, true]]);
  expect(telegram.requests.map((request) => request.method)).toContain("editMessageText");
});

test("fills another group anew and quietly (AC-12c)", async () => {
  const id = await makeOrder();
  await drain(start());
  telegram.requests.length = 0;

  await drain(start("-100999"));

  expect(sends()).toEqual([[id, true]]);
  expect((await getSender()).chatId).toBe("-100999");
});

test("asks nothing of Telegram with half of the settings (AC-12)", async () => {
  await makeOrder();

  expect(await start("", "test-token")()).toBeNull();

  expect(await getSender()).toMatchObject({ state: "bad_settings", error: expect.any(String) });
  expect(telegram.requests).toEqual([]);
});

test("reports a wrong token at once and sends what it missed quietly once fixed (AC-12)", async () => {
  telegram.refuse = () => ({ error_code: 401, description: "Unauthorized" });
  const tick = start();

  expect(await tick()).toBe(60_000);
  expect(await getSender()).toMatchObject({ state: "bad_settings", error: "Unauthorized" });
  expect(await listCards()).toEqual([]);

  const missed = await makeOrder();
  telegram.refuse = () => undefined;
  await drain(tick);

  expect(sends()).toEqual([[missed, true]]);
  expect(await getSender()).toMatchObject({ state: "on", error: null });
});

test("keeps the cards while the group is unavailable and catches up with sound (AC-11b)", async () => {
  const old = await makeOrder();
  const tick = start();
  await drain(tick);
  telegram.refuse = () => ({ error_code: 403, description: "Forbidden: bot was kicked" });
  const fresh = await makeOrder();
  await getPool().query("UPDATE orders SET ttn = 'TEST-2' WHERE id = ?", [old]);

  expect(await tick()).toBe(60_000);
  expect(await tick()).toBe(60_000);
  expect(await getSender()).toMatchObject({ state: "group_unavailable", error: "Forbidden: bot was kicked" });
  expect(await listCards()).toMatchObject([
    { orderId: old, lostAt: null },
    { orderId: fresh, messageId: null, lostAt: null },
  ]);

  telegram.refuse = () => undefined;
  telegram.requests.length = 0;
  await drain(tick);

  expect(sends()).toEqual([[fresh, false]]);
  expect((await getSender()).state).toBe("on");
});

test("waits longer while Telegram is down, marks what lags, then catches up (AC-08, AC-10)", async () => {
  const tick = start();
  await drain(tick);
  telegram.refuse = () => ({ error_code: 502, description: "Bad Gateway" });
  const first = await makeOrder();
  const second = await makeOrder();

  const pauses = [];
  for (let i = 0; i < 7; i++) pauses.push(await tick());

  expect(pauses).toEqual([3_000, 6_000, 12_000, 24_000, 48_000, 60_000, 60_000]);
  expect(await listCards()).toMatchObject([
    { orderId: first, failedSince: expect.any(Date), error: "Bad Gateway" },
    { orderId: second, failedSince: expect.any(Date), error: "Bad Gateway" },
  ]);
  expect((await getSender()).state).toBe("on");

  telegram.refuse = () => undefined;
  telegram.requests.length = 0;
  await drain(tick);

  // Cards that were late because of the outage still ring (AC-01b).
  expect(sends()).toEqual([
    [first, false],
    [second, false],
  ]);
  expect(await listCards()).toMatchObject([
    { messageId: expect.any(Number), failedSince: null },
    { messageId: expect.any(Number), failedSince: null },
  ]);
});

test("waits as long as Telegram asks", async () => {
  telegram.refuse = () => ({ error_code: 429, description: "Too Many Requests", parameters: { retry_after: 90 } });

  expect(await start()()).toBe(90_000);
});

test("starts the pauses over once Telegram answers the group check", async () => {
  telegram.refuse = () => ({ error_code: 502, description: "Bad Gateway" });
  const tick = start();
  expect([await tick(), await tick(), await tick()]).toEqual([3_000, 6_000, 12_000]);

  telegram.refuse = () => undefined;
  await tick();
  await makeOrder();
  telegram.refuse = () => ({ error_code: 502, description: "Bad Gateway" });

  expect(await tick()).toBe(3_000);
});

test("starts the pauses over once nothing waits", async () => {
  const tick = start();
  await drain(tick);
  telegram.refuse = () => ({ error_code: 502, description: "Bad Gateway" });
  const id = await makeOrder();
  expect([await tick(), await tick()]).toEqual([3_000, 6_000]);

  await getPool().query("UPDATE orders SET deleted_at = NOW() WHERE id = ?", [id]);
  await drain(tick);
  await makeOrder();

  expect(await tick()).toBe(3_000);
});

test("writes a refused group check to the log", async () => {
  telegram.refuse = () => ({ error_code: 403, description: "Forbidden: bot was kicked" });

  await start()();

  expect(console.warn).toHaveBeenCalledWith("group check: Forbidden: bot was kicked");
});

test("a copy without settings leaves the copied cards alone (AC-13)", async () => {
  const id = await makeOrder();
  await drain(start());
  const copied = await listCards();
  await getPool().query("UPDATE orders SET ttn = 'TEST-2' WHERE id = ?", [id]);
  await makeOrder();
  telegram.requests.length = 0;

  expect(await start("", "")()).toBeNull();

  expect(telegram.requests).toEqual([]);
  expect(await listCards()).toEqual(copied);
});

test("outlives a database that does not answer", async () => {
  const tick = start();
  const query = vi.spyOn(getPool(), "execute").mockRejectedValue(new Error("no database"));

  expect(await tick()).toBe(3_000);

  query.mockRestore();
  expect(await tick()).toBe(3_000);
});
