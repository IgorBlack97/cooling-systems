import { afterAll, afterEach, beforeEach, expect, test, vi } from "vitest";
import { syncStep } from "@/modules/notifications";
import { telegramClient } from "@/modules/notifications/data/telegram";
import { cancelOrder, createOrder, deleteOrder, setOrderPaid, setOrderStatus, updateOrder } from "@/modules/orders";
import { getPool } from "@/shared/db";
import { fakeTelegram } from "./fake-telegram";
import { resetDatabase } from "./fixtures";
import { orderForm } from "./order-form";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const CHAT = "-100000";
let telegram: Awaited<ReturnType<typeof fakeTelegram>>;

beforeEach(async () => {
  await resetDatabase();
  telegram = await fakeTelegram();
  vi.stubEnv("TELEGRAM_API_URL", telegram.url);
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(async () => {
  await telegram.close();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
afterAll(async () => {
  await getPool().end();
});

// Everything the order form knows; a card may show only a part of it. All data is invented.
const form = (overrides: Record<string, unknown> = {}) =>
  orderForm({
    ttn: "20450000000000",
    kitName: "Kit 92",
    customerName: "Test Olena",
    phone: "+380000000000",
    comment: "Test comment",
    salePrice: "1777",
    ...overrides,
  });

async function savedOrder() {
  const result = await createOrder(crypto.randomUUID(), form());
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

// Runs an action of the CRM and returns what the group gets because of it.
async function sentAfter(action: Promise<{ ok: boolean }>) {
  expect((await action).ok).toBe(true);
  const before = telegram.requests.length;
  const client = telegramClient("test-token", CHAT);
  while ((await syncStep({ client, chatId: CHAT })).kind !== "idle");
  return telegram.requests.slice(before);
}

test("one card follows the order from its creation to its deletion (AC-01, AC-03, AC-05)", async () => {
  const id = await savedOrder();
  const state = async (action: Promise<{ ok: boolean }>) => {
    const [request, ...more] = await sentAfter(action);
    expect(more).toEqual([]);
    return [request.method, request.body.message_id, (request.body.text as string).split("\n").at(-1)];
  };

  expect(await state(Promise.resolve({ ok: true }))).toEqual(["sendMessage", undefined, "Стан: 📥 Прийняте"]);
  expect(await state(setOrderStatus(id, "shipped"))).toEqual(["editMessageText", 1, "Стан: 🚚 Відправлене"]);
  expect(await state(setOrderStatus(id, "done"))).toEqual(["editMessageText", 1, "Стан: ✅ Виконане"]);
  expect(await state(setOrderPaid(id, true))).toEqual(["editMessageText", 1, "Стан: ✅ ✅ Виконане й виплачене"]);
  expect(await state(setOrderPaid(id, false))).toEqual(["editMessageText", 1, "Стан: ✅ Виконане"]);
  expect(await state(cancelOrder(id))).toEqual(["editMessageText", 1, "Стан: ❌ Скасоване"]);
  expect(await state(deleteOrder(id))).toEqual(["editMessageText", 1, "🗑  Видалено"]);
});

test("a corrected tracking number moves the link of the card", async () => {
  const id = await savedOrder();
  const [sent] = await sentAfter(Promise.resolve({ ok: true }));
  const [edited] = await sentAfter(updateOrder(id, form({ ttn: "0500000000000" })));
  const [unknown] = await sentAfter(updateOrder(id, form({ ttn: "TEST-1" })));

  expect(sent.body.entities).toMatchObject([{ url: "https://novaposhta.ua/tracking/20450000000000" }]);
  expect(edited.body).toMatchObject({
    message_id: 1,
    text: expect.stringContaining("ТТН: 0 5000 0000 0000 (Укрпошта)"),
    entities: [{ url: "https://track.ukrposhta.ua/tracking_UA.html?barcode=0500000000000" }],
  });
  expect(unknown.body).not.toHaveProperty("entities");
});

test("the customer and the money never reach the group (AC-02)", async () => {
  const id = await savedOrder();
  const sent = await sentAfter(Promise.resolve({ ok: true }));
  const hidden = { customerName: "Test Ivan", phone: "+380111111111", comment: "Another", salePrice: "1888" };

  // None of it is on the card, so there is nothing to edit.
  expect(await sentAfter(updateOrder(id, form(hidden)))).toEqual([]);

  sent.push(...(await sentAfter(updateOrder(id, form({ ...hidden, kitName: "Kit 120" })))));
  expect(sent.map((request) => request.method)).toEqual(["sendMessage", "editMessageText"]);
  for (const { body } of sent) {
    expect(JSON.stringify(body)).not.toMatch(/Olena|Ivan|\+380|comment|Another|1777|1888/);
  }
});
