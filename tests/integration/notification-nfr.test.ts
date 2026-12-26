import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { RowDataPacket } from "mysql2";
import { afterAll, afterEach, beforeEach, expect, test, vi } from "vitest";
import { createSender } from "@/modules/notifications/worker/loop";
import { createOrder } from "@/modules/orders";
import { getPool } from "@/shared/db";
import { fakeTelegram } from "./fake-telegram";
import { makeBatch, makeOrder, resetDatabase } from "./fixtures";
import { orderForm } from "./order-form";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const CHAT = "-100000";
const TOKEN = "123456:test-secret";
let telegram: Awaited<ReturnType<typeof fakeTelegram>>;
let logged: unknown[][];

beforeEach(async () => {
  await resetDatabase();
  telegram = await fakeTelegram();
  vi.stubEnv("TELEGRAM_API_URL", telegram.url);
  logged = [];
  for (const level of ["log", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((...line) => void logged.push(line));
  }
});
afterEach(async () => {
  await telegram.close();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
afterAll(async () => {
  await getPool().end();
});

// Runs the sender on a clock of its own: each pause it asks for moves the clock, nothing is waited for.
function senderOnClock() {
  const clock = { now: 0 };
  let tick = createSender(TOKEN, CHAT);
  return {
    clock,
    restart: () => void (tick = createSender(TOKEN, CHAT)),
    async step() {
      const pause = await tick();
      clock.now += pause!;
      return pause!;
    },
    async drain() {
      for (let i = 0; i < 500; i++) if ((await this.step()) === 5_000) return;
      throw new Error("The sender never became idle");
    },
  };
}

const orders = (count: number) => Promise.all(Array.from({ length: count }, () => makeOrder()));
const change = (id: number, ttn: string) => getPool().query("UPDATE orders SET ttn = ? WHERE id = ?", [ttn, id]);
const sentTo = (method: string) => telegram.requests.filter((request) => request.method === method);
const figure = (name: string, value: number) => process.stdout.write(`NFR ${name}: ${value}\n`);

test("fills 100 cards at no more than 20 requests a minute (AC-07)", async () => {
  await orders(100);
  const sender = senderOnClock();
  const times: number[] = [];
  for (let seen = 0; sentTo("sendMessage").length < 100; seen = telegram.requests.length) {
    const before = sender.clock.now;
    await sender.step();
    if (telegram.requests.length > seen) times.push(before);
  }

  const busiest = Math.max(...times.map((from) => times.filter((at) => at >= from && at < from + 60_000).length));
  figure("most requests in 60 s", busiest);
  expect(busiest).toBeLessThanOrEqual(20);
});

test("shows 95% of the changes within a minute at 3 changes a minute", async () => {
  const ids = await orders(100);
  const sender = senderOnClock();
  await sender.drain();

  const start = sender.clock.now;
  const waiting = new Map<string, number>();
  const delays: number[] = [];
  for (let next = 0, seen = telegram.requests.length; next < 30 || waiting.size; ) {
    if (next < 30 && sender.clock.now >= start + next * 20_000) {
      await change(ids[next], `CHANGE-${next}`);
      waiting.set(`CHANGE-${next}`, start + next * 20_000);
      next++;
    }
    await sender.step();
    for (const { body } of telegram.requests.slice(seen)) {
      const ttn = String(body.text).match(/CHANGE-\d+/)?.[0];
      if (ttn && waiting.has(ttn)) delays.push(sender.clock.now - waiting.get(ttn)!);
      if (ttn) waiting.delete(ttn);
    }
    seen = telegram.requests.length;
  }

  const p95 = delays.sort((a, b) => a - b)[Math.ceil(delays.length * 0.95) - 1];
  figure("p95 card delay, ms", p95);
  expect(delays).toHaveLength(30);
  expect(p95).toBeLessThanOrEqual(60_000);
});

test("catches up 20 lagging cards within 5 minutes of Telegram returning (AC-08)", async () => {
  const sender = senderOnClock();
  await sender.drain();
  telegram.refuse = () => ({ error_code: 502, description: "Bad Gateway" });
  await orders(20);
  for (let i = 0; i < 10; i++) await sender.step();

  telegram.refuse = () => undefined;
  telegram.requests.length = 0;
  const back = sender.clock.now;
  // The longest pause may have just begun when the connection returned.
  sender.clock.now += 60_000;
  await sender.drain();

  const took = sender.clock.now - back;
  figure("catch-up of 20 cards, ms", took);
  expect(sentTo("sendMessage")).toHaveLength(20);
  expect(took).toBeLessThanOrEqual(300_000);
});

test("loses nothing and repeats nothing when the CRM restarts while filling (AC-07)", async () => {
  const ids = await orders(30);
  const sender = senderOnClock();
  for (let i = 0; i < 15; i++) await sender.step();
  await change(ids[0], "CHANGED-BEFORE-RESTART");

  sender.restart();
  await sender.drain();

  expect(sentTo("sendMessage")).toHaveLength(30);
  expect(sentTo("sendMessage").every(({ body }) => body.disable_notification)).toBe(true);
  expect(sentTo("editMessageText")).toMatchObject([
    { body: { text: expect.stringContaining("CHANGED-BEFORE-RESTART") } },
  ]);
});

// The 95th percentile of 20 saves, in milliseconds.
async function saveTime(batch: number) {
  const durations: number[] = [];
  for (let i = 0; i < 20; i++) {
    const start = performance.now();
    const result = await createOrder(crypto.randomUUID(), orderForm({ parts: [{ batchId: batch, quantity: "1" }] }));
    durations.push(performance.now() - start);
    expect(result.ok).toBe(true);
  }
  return Math.round(durations.sort((a, b) => a - b)[18]);
}

test("saving an order is not slower while Telegram does not answer (AC-08)", async () => {
  const silent = createServer(() => {});
  await new Promise<void>((resolve) => silent.listen(0, "127.0.0.1", resolve));
  const batch = await makeBatch({ quantity: 100, remaining: 100 });
  const alone = await saveTime(batch);

  vi.stubEnv("TELEGRAM_API_URL", `http://127.0.0.1:${(silent.address() as AddressInfo).port}`);
  const hanging = createSender(TOKEN, CHAT)();
  const beside = await saveTime(batch);

  silent.closeAllConnections();
  silent.close();
  await hanging;
  figure("p95 save alone, ms", alone);
  figure("p95 save beside a hanging sender, ms", beside);
  expect(beside - alone).toBeLessThanOrEqual(200);
});

test("keeps the bot token out of the log and of the database", async () => {
  await orders(2);
  telegram.refuse = () => ({ error_code: 401, description: `Unauthorized ${TOKEN}` });
  await senderOnClock().step();
  telegram.refuse = (request) =>
    request.method === "getChat" ? undefined : { error_code: 400, description: `Bad Request: ${TOKEN}` };
  const sender = senderOnClock();
  await sender.step();
  await sender.step();
  vi.stubEnv("TELEGRAM_API_URL", "http://127.0.0.1:1");
  await sender.step();

  const [cards] = await getPool().query<RowDataPacket[]>("SELECT * FROM notification_cards");
  const [state] = await getPool().query<RowDataPacket[]>("SELECT * FROM notification_sender");
  expect(cards.length).toBeGreaterThan(0);
  expect(logged.length).toBeGreaterThan(0);
  expect(JSON.stringify([cards, state, logged])).not.toContain("test-secret");
});

test("never reads the group and changes no order (AC-14)", async () => {
  const [id] = await orders(1);
  const orderRows = () => getPool().query<RowDataPacket[]>("SELECT * FROM orders").then(([rows]) => rows);
  const sender = senderOnClock();
  await sender.drain();
  await change(id, "TEST-2");
  const before = await orderRows();

  await sender.drain();

  expect(new Set(telegram.requests.map((request) => request.method))).toEqual(
    new Set(["getChat", "sendMessage", "editMessageText"]),
  );
  expect(await orderRows()).toEqual(before);
});
