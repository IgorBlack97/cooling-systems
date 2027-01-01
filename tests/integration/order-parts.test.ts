import type { RowDataPacket } from "mysql2";
import { afterAll, beforeEach, expect, test } from "vitest";
import { getOrderParts, returnOrderParts, setOrderParts } from "@/modules/inventory";
import { getPool, withTransaction } from "@/shared/db";
import { makeBatch, makeOrder, resetDatabase } from "./fixtures";

beforeEach(resetDatabase);
afterAll(async () => {
  await getPool().end();
});

async function stock(batchId: number) {
  const [rows] = await getPool().query<RowDataPacket[]>("SELECT remaining FROM batches WHERE id = ?", [batchId]);
  return rows[0].remaining;
}

const set = (orderId: number, parts: { batchId: number; quantity: number }[]) =>
  withTransaction((connection) => setOrderParts(connection, orderId, parts, null));

test("takes units from two batches and copies their data (AC-08)", async () => {
  const first = await makeBatch({ remaining: 2 });
  const second = await makeBatch({ name: "Cooler 80", price_mode: "unit", price_amount: "90.00" });
  const order = await makeOrder();

  const result = await set(order, [
    { batchId: second, quantity: 3 },
    { batchId: first, quantity: 2 },
  ]);

  expect(result).toMatchObject({
    ok: true,
    parts: [
      { batchId: first, name: "Cooler 92", priceMode: "total", priceAmount: "5213.00", batchQuantity: 40, quantity: 2 },
      { batchId: second, priceMode: "unit", priceAmount: "90.00", quantity: 3 },
    ],
  });
  expect([await stock(first), await stock(second)]).toEqual([0, 37]);
});

test("changes the stock only by the difference and keeps the copied price", async () => {
  const kept = await makeBatch();
  const dropped = await makeBatch();
  const order = await makeOrder();
  await set(order, [
    { batchId: kept, quantity: 3 },
    { batchId: dropped, quantity: 5 },
  ]);
  await getPool().query("UPDATE batches SET price_amount = 1 WHERE id = ?", [kept]);

  const result = await set(order, [{ batchId: kept, quantity: 4 }]);

  expect(result).toMatchObject({ ok: true, parts: [{ batchId: kept, quantity: 4, priceAmount: "5213.00" }] });
  expect([await stock(kept), await stock(dropped)]).toEqual([36, 40]);
});

test("refuses to take more than is left and changes nothing (AC-10)", async () => {
  const enough = await makeBatch();
  const short = await makeBatch({ remaining: 2 });
  const order = await makeOrder();

  const result = await set(order, [
    { batchId: enough, quantity: 1 },
    { batchId: short, quantity: 3 },
    { batchId: 999999, quantity: 1 },
  ]);

  expect(result).toEqual({
    ok: false,
    shortages: [
      { batchId: short, available: 2 },
      { batchId: 999999, available: 0 },
    ],
  });
  expect([await stock(enough), await stock(short)]).toEqual([40, 2]);
  expect(await getOrderParts(order)).toEqual([]);
});

test("counts the units the order already holds as available", async () => {
  const batch = await makeBatch({ remaining: 3 });
  const order = await makeOrder();
  await set(order, [{ batchId: batch, quantity: 3 }]);

  expect(await set(order, [{ batchId: batch, quantity: 3 }])).toMatchObject({ ok: true });
  expect(await set(order, [{ batchId: batch, quantity: 4 }])).toEqual({
    ok: false,
    shortages: [{ batchId: batch, available: 3 }],
  });
});

test("takes nothing more from a written-off batch, but keeps and returns what is held (AC-36)", async () => {
  const batch = await makeBatch({ remaining: 10 });
  const order = await makeOrder();
  await set(order, [{ batchId: batch, quantity: 3 }]);
  await getPool().query("UPDATE batches SET written_off_at = UTC_TIMESTAMP() WHERE id = ?", [batch]);

  expect(await set(await makeOrder(), [{ batchId: batch, quantity: 1 }])).toEqual({
    ok: false,
    shortages: [{ batchId: batch, available: 0 }],
  });
  expect(await set(order, [{ batchId: batch, quantity: 4 }])).toEqual({
    ok: false,
    shortages: [{ batchId: batch, available: 3 }],
  });
  expect(await set(order, [{ batchId: batch, quantity: 2 }])).toMatchObject({ ok: true });
  expect(await stock(batch)).toBe(8);
});

test("takes nothing from a batch that is still on the way (AC-38)", async () => {
  const batch = await makeBatch({ received_at: null });

  expect(await set(await makeOrder(), [{ batchId: batch, quantity: 1 }])).toEqual({
    ok: false,
    shortages: [{ batchId: batch, available: 0 }],
  });
  expect(await stock(batch)).toBe(40);
});

test("returns the parts once and keeps their lines", async () => {
  const batch = await makeBatch();
  const order = await makeOrder();
  await set(order, [{ batchId: batch, quantity: 5 }]);

  await withTransaction((connection) => returnOrderParts(connection, order, null));
  await withTransaction((connection) => returnOrderParts(connection, order, null));

  expect(await stock(batch)).toBe(40);
  expect(await getOrderParts(order)).toMatchObject([{ batchId: batch, quantity: 5 }]);
});
