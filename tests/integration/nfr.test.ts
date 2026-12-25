import type { RowDataPacket } from "mysql2";
import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { createBatch, listBatches } from "@/modules/inventory";
import { createOrder, getDebt, listOrders } from "@/modules/orders";
import { getPool } from "@/shared/db";
import { makeBatch, resetDatabase } from "./fixtures";
import { orderForm } from "./order-form";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(resetDatabase);
afterAll(async () => {
  await getPool().end();
});

const take = (batchIds: number[]) =>
  createOrder(crypto.randomUUID(), orderForm({ parts: batchIds.map((batchId) => ({ batchId, quantity: "1" })) }));

const remaining = async () => (await listBatches()).map((batch) => batch.remaining);

test("two orders from two windows cannot overdraw a batch (AC-10)", async () => {
  for (let round = 0; round < 10; round++) {
    await resetDatabase();
    const batch = await makeBatch({ remaining: 1 });

    const results = await Promise.all([take([batch]), take([batch])]);

    expect(results.map((result) => result.ok).sort()).toEqual([false, true]);
    expect(await remaining()).toEqual([0]);
  }
});

test("orders taking the same batches in a different order do not deadlock", async () => {
  const first = await makeBatch({ quantity: 100, remaining: 100 });
  const second = await makeBatch({ quantity: 100, remaining: 100 });

  const results = await Promise.all(
    Array.from({ length: 20 }, (_, index) => take(index % 2 ? [first, second] : [second, first])),
  );

  expect(results.every((result) => result.ok)).toBe(true);
  expect(await remaining()).toEqual([80, 80]);
});

// The 95th percentile of the run, in milliseconds.
async function p95(run: () => Promise<unknown>, times = 20): Promise<number> {
  const durations: number[] = [];
  for (let index = 0; index < times; index++) {
    const start = performance.now();
    await run();
    durations.push(performance.now() - start);
  }
  return Math.round(durations.sort((a, b) => a - b)[Math.ceil(times * 0.95) - 1]);
}

test("stays within the latency limits with 2000 orders", async () => {
  const batch = await makeBatch({ quantity: 1000, remaining: 1000 });
  const rows = Array.from({ length: 2000 }, (_, index) => [
    crypto.randomUUID(), `LOAD-${index}`, `Test ${index}`, 1, 120, 1600, 0.6, 7, 100, 792, 1488, 696, 596,
  ]);
  await getPool().query(
    `INSERT INTO orders (form_key, ttn, customer_name, kit_count, weight_grams, sale_price, gram_price,
       tax_percent, owner_fee_per_kit, cost_amount, after_tax_amount, margin_amount, contractor_auto_amount)
     VALUES ?`,
    [rows],
  );

  const timings = {
    saveOrder: await p95(async () => expect((await take([batch])).ok).toBe(true)),
    saveBatch: await p95(() =>
      createBatch({ kind: "cooler", name: "Load", shop: "", quantity: "1", priceMode: "unit", priceAmount: "1" }),
    ),
    listOrders: await p95(() => Promise.all([listOrders({}), getDebt()])),
    listStock: await p95(() => listBatches()),
  };
  console.log("p95, ms:", JSON.stringify(timings));

  expect(timings.saveOrder).toBeLessThanOrEqual(1000);
  expect(timings.saveBatch).toBeLessThanOrEqual(1000);
  expect(timings.listOrders).toBeLessThanOrEqual(1500);
  expect(timings.listStock).toBeLessThanOrEqual(1500);
  const [count] = await getPool().query<RowDataPacket[]>("SELECT COUNT(*) AS count FROM orders");
  expect(count[0].count).toBe(2020);
});
