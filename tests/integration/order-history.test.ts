import { readFileSync } from "node:fs";
import { afterAll, afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  cancelOrder,
  createOrder,
  deleteOrder,
  listEvents,
  setOrderPaid,
  setOrderStatus,
  updateOrder,
} from "@/modules/orders";
import { readBatchHistory } from "@/modules/inventory";
import { getPool } from "@/shared/db";
import { readAccess, signIn } from "@/shared/lib/access";
import { makeBatch, makeOrder, makeOrderPart, resetDatabase } from "./fixtures";
import { orderForm } from "./order-form";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const cookie = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => cookie }) }));

const ENV = {
  PUBLIC_HOST: "crm.example.com",
  SESSION_KEY: "integration-key",
  USERS: JSON.stringify([
    { login: "Власник", password: "owner-password" },
    { login: "Підрядник", password: "contractor-password", name: "Майстерня" },
  ]),
};

beforeEach(resetDatabase);
afterEach(() => {
  vi.unstubAllEnvs();
  cookie.value = undefined;
});
afterAll(async () => {
  await getPool().end();
});

// The next actions are made by this user of the server.
async function as(login: string, password: string) {
  for (const [name, value] of Object.entries(ENV)) vi.stubEnv(name, value);
  cookie.value = (await signIn(readAccess(ENV)!, login, password))!;
}

async function created(overrides: Record<string, unknown> = {}) {
  const result = await createOrder(crypto.randomUUID(), orderForm(overrides));
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

// The oldest first.
const history = async (id: number) => (await listEvents(id)).reverse().map(({ kind, actor }) => [kind, actor]);

test("tells who did what to an order and when", async () => {
  await as("власник", "owner-password");
  const id = await created();
  await as("підрядник", "contractor-password");
  await setOrderStatus(id, "shipped");
  await as("власник", "owner-password");
  await setOrderStatus(id, "done");
  await setOrderPaid(id, true);

  expect(await history(id)).toEqual([
    ["created", "Власник"],
    ["status", "Майстерня"],
    ["status", "Власник"],
    ["paid", "Власник"],
  ]);
  const [paid, done] = await listEvents(id);
  expect(done.changes).toEqual([{ field: "status", from: "shipped", to: "done" }]);
  expect(Math.abs(paid.createdAt.getTime() - Date.now())).toBeLessThan(60_000);
});

test("records every other action, without a name where there is no login", async () => {
  const id = await created();
  await setOrderStatus(id, "shipped");
  await setOrderPaid(id, true);
  await setOrderPaid(id, false);
  await cancelOrder(id);
  await deleteOrder(id);

  expect(await history(id)).toEqual(
    ["created", "status", "paid", "unpaid", "cancelled", "deleted"].map((kind) => [kind, null]),
  );
});

test("an edit keeps the old and the new values, parts included", async () => {
  const batch = await makeBatch();
  const id = await created({ parts: [{ batchId: batch, quantity: "1" }] });

  await updateOrder(id, orderForm({ salePrice: "1700", comment: "Подзвонити", parts: [{ batchId: batch, quantity: "3" }] }));

  expect((await listEvents(id))[0]).toMatchObject({
    kind: "edited",
    changes: [
      { field: "comment", from: null, to: "Подзвонити" },
      { field: "salePrice", from: "1600.00", to: "1700.00" },
      { field: "part", kind: "cooler", name: "Cooler 92", from: 1, to: 3 },
    ],
  });
});

test("nothing is recorded when nothing was changed or the change was refused", async () => {
  const batch = await makeBatch({ quantity: 1, remaining: 1 });
  const id = await created();

  await updateOrder(id, orderForm());
  await setOrderStatus(id, "accepted");
  expect((await setOrderPaid(id, true)).ok).toBe(false);
  expect((await updateOrder(id, orderForm({ parts: [{ batchId: batch, quantity: "2" }] }))).ok).toBe(false);

  expect(await history(id)).toEqual([["created", null]]);
});

test("a repeated submit of one form is recorded once", async () => {
  const key = crypto.randomUUID();
  const results = await Promise.all([createOrder(key, orderForm()), createOrder(key, orderForm())]);

  const [first, second] = results.map((result) => (result.ok ? result.data.id : null));
  expect(first).toBe(second);
  expect(await history(first!)).toEqual([["created", null]]);
});

test("the migration gives older orders the events whose time is known, once", async () => {
  const file = readFileSync("db/migrations/20261231000001_fill_order_events.sql", "utf8");
  const up = file.split("-- migrate:down")[0].replace("-- migrate:up", "");
  const old = await makeOrder({
    status: "done",
    created_at: "2026-12-01 10:00:00",
    paid_at: "2026-12-05 10:00:00",
    deleted_at: "2026-12-06 10:00:00",
  });
  const recorded = await created();

  await getPool().query(up);
  await getPool().query(up);

  expect((await listEvents(old)).reverse().map(({ kind, actor, createdAt }) => [kind, actor, createdAt.toISOString()])).toEqual([
    ["created", null, "2026-12-01T10:00:00.000Z"],
    ["paid", null, "2026-12-05T10:00:00.000Z"],
    ["deleted", null, "2026-12-06T10:00:00.000Z"],
  ]);
  expect(await history(recorded)).toEqual([["created", null]]);
});

test("a batch tells which orders took its units and gave them back, and by whom (AC-37)", async () => {
  const batch = await makeBatch();
  await as("власник", "owner-password");
  const id = await created({ parts: [{ batchId: batch, quantity: "3" }] });
  await updateOrder(id, orderForm({ parts: [{ batchId: batch, quantity: "5" }] }));
  await updateOrder(id, orderForm({ comment: "Подзвонити", parts: [{ batchId: batch, quantity: "5" }] }));
  await updateOrder(id, orderForm({ parts: [{ batchId: batch, quantity: "4" }] }));
  await as("підрядник", "contractor-password");
  await cancelOrder(id);
  await deleteOrder(id);

  const events = (await readBatchHistory(batch)).reverse();
  expect(events.map(({ kind, quantity, actor }) => [kind, quantity, actor])).toEqual([
    ["taken", 3, "Власник"],
    ["taken", 2, "Власник"],
    ["returned", 1, "Власник"],
    ["returned", 4, "Майстерня"],
  ]);
  expect(events.every((event) => event.orderId === id)).toBe(true);
});

test("a refused order leaves no trace in the history of a batch", async () => {
  const enough = await makeBatch();
  const short = await makeBatch({ remaining: 1 });
  const parts = [{ batchId: enough, quantity: "1" }, { batchId: short, quantity: "2" }];

  expect((await createOrder(crypto.randomUUID(), orderForm({ parts }))).ok).toBe(false);

  expect(await readBatchHistory(enough)).toEqual([]);
});

test("the migration gives older batches the events whose time is known, once", async () => {
  const file = readFileSync("db/migrations/20270101000002_fill_batch_events.sql", "utf8");
  const up = file.split("-- migrate:down")[0].replace("-- migrate:up", "");
  const batch = await makeBatch({ created_at: "2026-12-01 10:00:00", written_off_at: "2026-12-09 10:00:00", remaining: 2 });
  const order = await makeOrder({ created_at: "2026-12-02 10:00:00" });
  await makeOrderPart(order, batch, { quantity: 3, returned_at: "2026-12-05 10:00:00" });
  // Its batch was deleted after the parts came back.
  await makeOrderPart(order, 999999);

  await getPool().query(up);
  await getPool().query(up);

  const events = (await readBatchHistory(batch)).reverse();
  expect(events.map(({ kind, quantity, orderId, createdAt }) => [kind, quantity, orderId, createdAt.toISOString()])).toEqual([
    ["created", 40, null, "2026-12-01T10:00:00.000Z"],
    ["taken", 3, order, "2026-12-02T10:00:00.000Z"],
    ["returned", 3, order, "2026-12-05T10:00:00.000Z"],
    ["written_off", 2, null, "2026-12-09T10:00:00.000Z"],
  ]);
});
