import { afterAll, afterEach, beforeEach, expect, test, vi } from "vitest";
import { listCards } from "@/modules/notifications/data/cards";
import { getSender } from "@/modules/notifications/data/sender";
import { telegramClient } from "@/modules/notifications/data/telegram";
import { syncStep } from "@/modules/notifications";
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
});
afterEach(async () => {
  await telegram.close();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
afterAll(async () => {
  await getPool().end();
});

const step = (now?: Date) => syncStep({ client: telegramClient("test-token", CHAT), chatId: CHAT }, now);
const change = (id: number, values: Record<string, unknown>) =>
  getPool().query("UPDATE orders SET ?, updated_at = updated_at + INTERVAL 1 SECOND WHERE id = ?", [values, id]);
const methods = () => telegram.requests.map((request) => request.method);

test("sends the card of a new order with sound, once (AC-01)", async () => {
  const id = await makeOrder({ kit_name: "Kit 92" });

  expect(await step()).toEqual({ kind: "requested" });
  expect(await step()).toEqual({ kind: "idle" });

  expect(telegram.requests).toEqual([
    {
      method: "sendMessage",
      body: {
        chat_id: CHAT,
        text: `Замовлення №${id}\nКомплект: Kit 92\nТТН: TEST-1\nСтан: Прийняте`,
        disable_notification: false,
      },
    },
  ]);
  expect(await listCards()).toMatchObject([{ orderId: id, messageId: 1, unconfirmed: false }]);
  expect((await getSender()).chatId).toBe(CHAT);
});

test("edits the same card after a change and after deletion (AC-03, AC-05)", async () => {
  const id = await makeOrder();
  await step();

  await change(id, { ttn: "TEST-2" });
  await step();
  await change(id, { deleted_at: new Date() });
  await step();

  expect(methods()).toEqual(["sendMessage", "editMessageText", "editMessageText"]);
  expect(telegram.requests[1].body).toMatchObject({ message_id: 1, text: expect.stringContaining("ТТН: TEST-2") });
  expect(telegram.requests[2].body).toMatchObject({ message_id: 1, text: expect.stringMatching(/Видалено$/) });
});

test("edits again after a reply that never came (AC-04)", async () => {
  const id = await makeOrder();
  await step();
  await change(id, { ttn: "TEST-2" });
  telegram.refuse = () => ({ error_code: 502, description: "Bad Gateway" });

  expect(await step()).toEqual({ kind: "fault", fault: { kind: "temporary", reason: "Bad Gateway" } });
  expect(await listCards()).toMatchObject([{ unconfirmed: true }]);

  await change(id, { ttn: "TEST-1" });
  telegram.refuse = () => undefined;
  await step();

  expect(methods()).toHaveLength(3);
  expect(await listCards()).toMatchObject([{ unconfirmed: false, sentText: expect.stringContaining("TEST-1") }]);
});

test("creates no card for an order deleted before its first one (AC-06)", async () => {
  const id = await makeOrder();
  telegram.refuse = () => ({ error_code: 400, description: "Bad Request: message is too long" });
  await step();
  await change(id, { deleted_at: new Date() });

  expect(await step(new Date(Date.now() + 61_000))).toEqual({ kind: "tidied" });
  expect(await listCards()).toEqual([]);
});

test("a refused card waits a minute and does not hold up the others (AC-09)", async () => {
  const first = await makeOrder({ ttn: "REFUSED" });
  const second = await makeOrder();
  telegram.refuse = (request) =>
    String(request.body.text).includes("REFUSED")
      ? { error_code: 400, description: "Bad Request: message is too long" }
      : undefined;
  const now = new Date("2026-12-10T10:00:00Z");

  await step(now);
  await step(now);

  expect(await listCards()).toMatchObject([
    { orderId: first, messageId: null, retryAt: new Date("2026-12-10T10:01:00Z") },
    { orderId: second, messageId: 1 },
  ]);
  expect(await step(now)).toEqual({ kind: "idle" });
});

test("a card that cannot be edited is lost and gets no replacement (AC-11)", async () => {
  const id = await makeOrder();
  await step();
  await change(id, { ttn: "TEST-2" });
  telegram.refuse = () => ({ error_code: 400, description: "Bad Request: message to edit not found" });

  await step();
  expect(await step()).toEqual({ kind: "idle" });

  expect(await listCards()).toMatchObject([{ messageId: 1, lostAt: expect.any(Date) }]);
  expect(methods()).toEqual(["sendMessage", "editMessageText"]);
});

test("hands a fault of the whole group to the caller without losing the card (AC-11b)", async () => {
  const id = await makeOrder();
  await step();
  await change(id, { ttn: "TEST-2" });
  telegram.refuse = () => ({ error_code: 403, description: "Forbidden: bot was kicked" });

  expect(await step()).toEqual({
    kind: "fault",
    fault: { kind: "group_unavailable", reason: "Forbidden: bot was kicked" },
  });
  expect(await listCards()).toMatchObject([{ lostAt: null }]);
});
