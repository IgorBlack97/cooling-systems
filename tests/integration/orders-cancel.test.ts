import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { listBatches, setRemaining } from "@/modules/inventory";
import { cancelOrder, createOrder, deleteOrder, getOrder, setOrderPaid } from "@/modules/orders";
import { getPool } from "@/shared/db";
import { makeBatch, makeOrder, resetDatabase } from "./fixtures";
import { orderForm } from "./order-form";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(resetDatabase);
afterAll(async () => {
  await getPool().end();
});

async function savedOrder(overrides: Record<string, unknown> = {}) {
  const batch = await makeBatch({ quantity: 10, remaining: 10 });
  const result = await createOrder(
    crypto.randomUUID(),
    orderForm({ parts: [{ batchId: batch, quantity: "3" }], ...overrides }),
  );
  if (!result.ok) throw new Error(result.message);
  return { id: result.data.id, batch };
}

const stockOf = async (id: number) => (await listBatches()).find((batch) => batch.id === id)!.remaining;

test("cancelling zeroes the amounts and returns the parts (AC-18)", async () => {
  const { id, batch } = await savedOrder({ contractorManual: "300" });

  expect((await cancelOrder(id)).ok).toBe(true);

  expect(await getOrder(id)).toMatchObject({
    status: "cancelled",
    salePrice: "0.00",
    cost: "0.00",
    afterTax: "0.00",
    margin: "0.00",
    contractorAuto: "0.00",
    contractorManual: null,
    weightGrams: "120.00",
    gramPrice: "0.6000",
  });
  expect(await stockOf(batch)).toBe(10);
});

test("returns the parts on top of a manual stock correction (ADR-0001)", async () => {
  const { id, batch } = await savedOrder();
  await setRemaining(batch, { remaining: "1" });

  await cancelOrder(id);

  expect(await stockOf(batch)).toBe(4);
});

test("a second cancel is refused and returns nothing twice (AC-19)", async () => {
  const { id, batch } = await savedOrder();

  const results = await Promise.all([cancelOrder(id), cancelOrder(id)]);

  expect(results.map((result) => result.ok).sort()).toEqual([false, true]);
  expect(await stockOf(batch)).toBe(10);
});

test("deleting hides the order, keeps its amounts and returns the parts once (AC-20)", async () => {
  const { id, batch } = await savedOrder();

  expect((await deleteOrder(id)).ok).toBe(true);

  expect(await getOrder(id)).toMatchObject({ deletedAt: expect.any(Date), cost: expect.not.stringMatching(/^0\.00$/) });
  expect(await stockOf(batch)).toBe(10);
  expect(await deleteOrder(id)).toMatchObject({ ok: false, message: "Видалене замовлення не змінюється." });
  expect(await cancelOrder(id)).toMatchObject({ ok: false });
  expect(await stockOf(batch)).toBe(10);
});

test("deleting a cancelled order returns nothing again", async () => {
  const { id, batch } = await savedOrder();
  await cancelOrder(id);

  expect((await deleteOrder(id)).ok).toBe(true);
  expect(await stockOf(batch)).toBe(10);
});

test("a paid order can be cancelled or deleted (AC-27)", async () => {
  const first = await savedOrder();
  const second = await savedOrder();
  await setOrderPaid(first.id, true);
  await setOrderPaid(second.id, true);

  expect((await cancelOrder(first.id)).ok).toBe(true);
  expect((await deleteOrder(second.id)).ok).toBe(true);
});

test("sets and clears the paid mark (AC-21)", async () => {
  const id = await makeOrder();

  await setOrderPaid(id, true);
  expect((await getOrder(id))!.paidAt).toBeInstanceOf(Date);
  await setOrderPaid(id, false);
  expect((await getOrder(id))!.paidAt).toBeNull();
});

test("a cancelled or deleted order cannot be marked paid", async () => {
  const cancelled = await makeOrder({ status: "cancelled" });
  const deleted = await makeOrder({ deleted_at: new Date() });

  expect(await setOrderPaid(cancelled, true)).toMatchObject({ ok: false });
  expect(await setOrderPaid(deleted, true)).toMatchObject({ ok: false });
});
