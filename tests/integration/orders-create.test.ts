import type { RowDataPacket } from "mysql2";
import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { listBatches } from "@/modules/inventory";
import { checkTtn, createOrder, getDebt, getOrder } from "@/modules/orders";
import { getPool } from "@/shared/db";
import { makeBatch, makeOrder, resetDatabase } from "./fixtures";
import { orderForm } from "./order-form";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(resetDatabase);
afterAll(async () => {
  await getPool().end();
});

const unit = (price: string, overrides = {}) =>
  makeBatch({ price_mode: "unit", price_amount: price, quantity: 10, remaining: 10, ...overrides });

async function orderCount() {
  const [rows] = await getPool().query<RowDataPacket[]>("SELECT COUNT(*) AS count FROM orders");
  return rows[0].count;
}

async function stockOf(id: number) {
  return (await listBatches()).find((batch) => batch.id === id)!.remaining;
}

async function create(input: unknown, key: string = crypto.randomUUID()) {
  const result = await createOrder(key, input);
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

test("stores the calculated order and takes the parts (AC-07)", async () => {
  const cooler = await unit("130.00");
  const board = await unit("180.00", { kind: "control_board" });
  const supply = await unit("150.00", { kind: "power_supply" });

  const id = await create(
    orderForm({
      parts: [
        { batchId: cooler, quantity: "3" },
        { batchId: board, quantity: "1" },
        { batchId: supply, quantity: "1" },
      ],
    }),
  );

  expect(await getOrder(id)).toMatchObject({
    status: "accepted",
    cost: "792.00",
    afterTax: "1488.00",
    margin: "696.00",
    contractorAuto: "596.00",
    contractorManual: null,
    paidAt: null,
  });
  expect([await stockOf(cooler), await stockOf(board), await stockOf(supply)]).toEqual([7, 9, 9]);
});

test("prices parts from two batches and takes the fee for two kits (AC-08)", async () => {
  const first = await unit("130.00", { remaining: 3 });
  const second = await unit("90.00");

  const id = await create(
    orderForm({
      kitCount: "2",
      weightGrams: "0",
      parts: [
        { batchId: first, quantity: "3" },
        { batchId: second, quantity: "3" },
      ],
    }),
  );

  expect(await getOrder(id)).toMatchObject({ cost: "660.00", margin: "828.00", contractorAuto: "628.00" });
  expect([await stockOf(first), await stockOf(second)]).toEqual([0, 7]);
});

test("stores nothing for invalid fields (AC-09)", async () => {
  const result = await createOrder(crypto.randomUUID(), orderForm({ ttn: "", weightGrams: "-1" }));

  expect(result).toMatchObject({
    ok: false,
    fieldErrors: { ttn: "Вкажіть ТТН", weightGrams: expect.any(String) },
  });
  expect(await orderCount()).toBe(0);
});

test("stores nothing when one batch is short and says what is available (AC-10)", async () => {
  const enough = await unit("130.00");
  const short = await unit("90.00", { remaining: 2 });

  const result = await createOrder(
    crypto.randomUUID(),
    orderForm({
      parts: [
        { batchId: enough, quantity: "1" },
        { batchId: short, quantity: "3" },
      ],
    }),
  );

  expect(result).toMatchObject({
    ok: false,
    fieldErrors: { "parts.1.quantity": "Не можна взяти більше за залишок. Доступно: 2" },
  });
  expect(await orderCount()).toBe(0);
  expect([await stockOf(enough), await stockOf(short)]).toEqual([10, 2]);
});

test("a failure after the parts were taken leaves no order and no deduction", async () => {
  // The cost of two such units does not fit its column, and it is written after the stock.
  const batch = await unit("9999999999.99");

  await expect(
    createOrder(crypto.randomUUID(), orderForm({ parts: [{ batchId: batch, quantity: "2" }] })),
  ).rejects.toMatchObject({ code: "ER_WARN_DATA_OUT_OF_RANGE" });

  expect(await orderCount()).toBe(0);
  expect(await stockOf(batch)).toBe(10);
});

test("saves an order without parts and optional fields (AC-26)", async () => {
  const id = await create(orderForm({ customerName: "" }));

  expect(await getOrder(id)).toMatchObject({ customerName: null, source: null, cost: "72.00" });
});

test("keeps the tax rate of an exempt order (AC-12) and a manual amount (AC-13)", async () => {
  const id = await create(orderForm({ taxExempt: true, contractorManual: "300" }));

  expect(await getOrder(id)).toMatchObject({
    taxExempt: true,
    taxPercent: "7.00",
    afterTax: "1600.00",
    contractorAuto: "1428.00",
    contractorManual: "300.00",
  });
});

test("a negative automatic amount can be replaced with zero (AC-15)", async () => {
  // Margin 132 − 72 = 60, fee 100.
  const amounts = { salePrice: "132", taxExempt: true };
  const kept = await create(orderForm(amounts));
  expect(await getOrder(kept)).toMatchObject({ contractorAuto: "-40.00", contractorManual: null });
  expect(await getDebt()).toEqual({ active: "0.00", expected: "-40.00" });

  const replaced = await create(orderForm({ ...amounts, contractorManual: "0" }));

  expect(await getOrder(replaced)).toMatchObject({ contractorAuto: "-40.00", contractorManual: "0.00" });
  expect(await getDebt()).toEqual({ active: "0.00", expected: "-40.00" });
});

test("a repeated submit of one form saves one order", async () => {
  const batch = await unit("130.00", { remaining: 1 });
  const form = orderForm({ parts: [{ batchId: batch, quantity: "1" }] });
  const key = crypto.randomUUID();

  const results = await Promise.all([createOrder(key, form), createOrder(key, form)]);
  results.push(await createOrder(key, form));

  expect(results.map((result) => result.ok)).toEqual([true, true, true]);
  expect(await orderCount()).toBe(1);
  expect(await stockOf(batch)).toBe(0);
});

test("finds a repeated TTN in orders that are not deleted (AC-11)", async () => {
  const done = await makeOrder({ ttn: "TEST-7", status: "done" });
  await makeOrder({ ttn: "TEST-7", deleted_at: new Date() });

  expect(await checkTtn(" TEST-7 ")).toEqual([{ id: done, status: "done" }]);
  expect(await checkTtn("TEST-7", done)).toEqual([]);
  expect(await checkTtn("TEST-8")).toEqual([]);
});

test("spaces do not hide a repeated TTN (AC-11)", async () => {
  const plain = await makeOrder({ ttn: "20450000000000" });
  const spaced = await makeOrder({ ttn: "0 5000 0000 0000" });
  // As copied from a web page.
  const unbroken = await makeOrder({ ttn: "20\u00a04500\u00a00000\u00a00001" });

  expect(await checkTtn("20 4500 0000 0000")).toEqual([{ id: plain, status: "accepted" }]);
  expect(await checkTtn("0500000000000")).toEqual([{ id: spaced, status: "accepted" }]);
  expect(await checkTtn("20450000000001")).toEqual([{ id: unbroken, status: "accepted" }]);
});

test("stores the extra spending as part of the cost (AC-34)", async () => {
  const id = await create(orderForm({ extraCost: "49,85" }));

  expect(await getOrder(id)).toMatchObject({ extraCost: "49.85", cost: "121.85", margin: "1366.15" });
});
