import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import { listBatches } from "@/modules/inventory";
import { createOrder, getOrder, setOrderPaid, setOrderStatus, updateOrder } from "@/modules/orders";
import { saveSettings } from "@/modules/settings";
import { getPool } from "@/shared/db";
import { makeBatch, makeOrder, resetDatabase } from "./fixtures";
import { orderForm } from "./order-form";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(resetDatabase);
afterAll(async () => {
  await getPool().end();
});

const paidRule = "Суми виплаченого замовлення незмінні, спершу зніміть позначку.";
const cancelledRule = "Скасоване замовлення не відновлюється, створіть нове.";

async function savedOrder(overrides: Record<string, unknown> = {}) {
  const batch = await makeBatch({ price_mode: "unit", price_amount: "130.00", quantity: 10, remaining: 10 });
  const form = orderForm({ parts: [{ batchId: batch, quantity: "3" }], ...overrides });
  const result = await createOrder(crypto.randomUUID(), form);
  if (!result.ok) throw new Error(result.message);
  return { id: result.data.id, batch, form };
}

const stockOf = async (id: number) => (await listBatches()).find((batch) => batch.id === id)!.remaining;

const pay = (id: number) => getPool().query("UPDATE orders SET paid_at = UTC_TIMESTAMP() WHERE id = ?", [id]);

test("recalculates from the order's own rates and moves only the difference (AC-16, AC-22)", async () => {
  const { id, batch, form } = await savedOrder();
  await saveSettings({ gramPrice: "2", taxPercent: "50", ownerFeePerKit: "500" });

  const result = await updateOrder(id, { ...form, parts: [{ batchId: batch, quantity: "5" }] });

  expect(result.ok).toBe(true);
  expect(await getOrder(id)).toMatchObject({
    gramPrice: "0.6000",
    taxPercent: "7.00",
    cost: "722.00",
    contractorAuto: "666.00",
  });
  expect(await stockOf(batch)).toBe(5);
});

test("keeps the manual amount through edits until it is cleared (AC-14)", async () => {
  const { id, form } = await savedOrder({ contractorManual: "300" });

  await updateOrder(id, { ...form, salePrice: "2000" });
  expect(await getOrder(id)).toMatchObject({ contractorManual: "300.00", contractorAuto: "1298.00" });

  await updateOrder(id, { ...form, contractorManual: "" });
  expect(await getOrder(id)).toMatchObject({ contractorManual: null, contractorAuto: "926.00" });
});

test("refuses a short batch and keeps the order as it was", async () => {
  const { id, batch, form } = await savedOrder();

  const result = await updateOrder(id, { ...form, ttn: "OTHER", parts: [{ batchId: batch, quantity: "11" }] });

  expect(result).toMatchObject({
    ok: false,
    fieldErrors: { "parts.0.quantity": "Не можна взяти більше за залишок. Доступно: 10" },
  });
  expect(await getOrder(id)).toMatchObject({ ttn: "TEST-0001" });
  expect(await stockOf(batch)).toBe(7);
});

describe("a paid order (AC-17)", () => {
  test("accepts contact fields", async () => {
    const { id, form } = await savedOrder();
    await pay(id);

    const result = await updateOrder(id, { ...form, ttn: "TEST-9", customerName: "Other", comment: "note" });

    expect(result.ok).toBe(true);
    expect(await getOrder(id)).toMatchObject({ ttn: "TEST-9", customerName: "Other", comment: "note" });
    expect((await setOrderStatus(id, "done")).ok).toBe(true);
  });

  test("refuses a change of amounts or parts", async () => {
    const { id, batch, form } = await savedOrder();
    await pay(id);

    expect(await updateOrder(id, { ...form, weightGrams: "121" })).toMatchObject({ ok: false, message: paidRule });
    expect(await updateOrder(id, { ...form, parts: [] })).toMatchObject({ ok: false, message: paidRule });
    expect(await stockOf(batch)).toBe(7);
  });
});

test("switches between accepted, shipped and done", async () => {
  const id = await makeOrder();

  for (const status of ["shipped", "done", "accepted"]) {
    expect((await setOrderStatus(id, status)).ok).toBe(true);
    expect(await getOrder(id)).toMatchObject({ status });
  }
});

test("the paid mark needs a shipped order and keeps it from going back", async () => {
  const id = await makeOrder();

  expect(await setOrderPaid(id, true)).toMatchObject({ ok: false });
  expect((await getOrder(id))!.paidAt).toBeNull();

  await setOrderStatus(id, "shipped");
  expect((await setOrderPaid(id, true)).ok).toBe(true);
  expect(await setOrderStatus(id, "accepted")).toMatchObject({ ok: false });
  expect((await setOrderStatus(id, "done")).ok).toBe(true);
  expect(await getOrder(id)).toMatchObject({ status: "done", paidAt: expect.any(Date) });
});

test("a cancelled order refuses every change (AC-19)", async () => {
  const id = await makeOrder({ status: "cancelled" });

  expect(await updateOrder(id, orderForm())).toMatchObject({ ok: false, message: cancelledRule });
  expect(await setOrderStatus(id, "done")).toMatchObject({ ok: false, message: cancelledRule });
});

test("a deleted or missing order is refused", async () => {
  const id = await makeOrder({ deleted_at: new Date() });

  expect(await updateOrder(id, orderForm())).toMatchObject({ message: "Видалене замовлення не змінюється." });
  expect(await setOrderStatus(999999, "done")).toMatchObject({ message: "Такого замовлення немає." });
});
