import { readFileSync } from "node:fs";
import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { cancelOrder, deleteOrder, listOrderFacts, setOrderPaid, setOrderStatus } from "@/modules/orders";
import { listBatchFacts, listPartFacts, readBatchHistory, setBatchWrittenOff } from "@/modules/inventory";
import { getPool } from "@/shared/db";
import { makeBatch, makeOrder, makeOrderPart, resetDatabase } from "./fixtures";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(resetDatabase);
afterAll(async () => {
  await getPool().end();
});

test("reads the sum in force and the days an order changed its status", async () => {
  const id = await makeOrder({ contractor_manual_amount: "500.00", source: "olx" });
  await makeOrder();
  await setOrderStatus(id, "shipped");
  await setOrderStatus(id, "done");
  await setOrderPaid(id, true);

  const [first, second] = await listOrderFacts();

  expect(first).toMatchObject({ id, cancelled: false, source: "olx", contractor: "500.00", salePrice: "1600.00" });
  for (const date of [first.createdAt, first.shippedAt, first.doneAt, first.paidAt]) expect(date).toBeInstanceOf(Date);
  expect(second).toMatchObject({ contractor: "596.00", shippedAt: null, doneAt: null, paidAt: null });
});

test("a status taken back has no date", async () => {
  const id = await makeOrder();
  await setOrderStatus(id, "done");
  await setOrderStatus(id, "shipped");

  const [order] = await listOrderFacts();
  expect(order.doneAt).toBeNull();
  expect(order.shippedAt).toBeInstanceOf(Date);
});

test("leaves out deleted orders and returned parts", async () => {
  const batch = await makeBatch({ remaining: 37 });
  const [kept, cancelled, deleted] = [await makeOrder(), await makeOrder(), await makeOrder()];
  for (const id of [kept, cancelled, deleted]) await makeOrderPart(id, batch);
  await cancelOrder(cancelled);
  await deleteOrder(deleted);

  expect((await listOrderFacts()).map((order) => [order.id, order.cancelled])).toEqual([[kept, false], [cancelled, true]]);
  expect(await listPartFacts()).toEqual([
    { orderId: kept, kind: "cooler", priceMode: "total", priceAmount: "5213.00", batchQuantity: 40, quantity: 1 },
  ]);
  expect(await listBatchFacts()).toMatchObject([{ kind: "cooler", quantity: 40, remaining: 39, writtenOffAt: null, priceAmount: "5213.00" }]);
});

test("the migration moves the write-offs of the first day to 2026 with their history, and no later ones", async () => {
  const file = readFileSync("db/migrations/20270101000003_move_write_offs_to_2026.sql", "utf8");
  const statements = file.split("-- migrate:down")[0].split(/;\n/).filter((text) => text.includes("UPDATE"));
  const [old, later, stock] = [await makeBatch(), await makeBatch(), await makeBatch()];
  for (const id of [old, later]) await setBatchWrittenOff(id, true);
  // Written off, put back and written off again: only the last time is moved.
  await setBatchWrittenOff(old, false);
  await setBatchWrittenOff(old, true);
  const pool = getPool();
  const setDay = async (id: number, at: string) => {
    await pool.query("UPDATE batches SET written_off_at = ? WHERE id = ?", [at, id]);
    await pool.query("UPDATE batch_events SET created_at = ? WHERE batch_id = ?", [at, id]);
  };
  await setDay(old, "2027-01-01 21:59:59");
  await setDay(later, "2027-01-01 22:00:00");

  for (const statement of statements) await pool.query(statement);

  const moved = "2026-12-31T10:00:00.000Z";
  const facts = await listBatchFacts();
  expect(statements).toHaveLength(2);
  expect(facts.map(({ writtenOffAt }) => writtenOffAt?.toISOString() ?? null)).toEqual([moved, "2027-01-01T22:00:00.000Z", null]);
  const days = async (id: number) => (await readBatchHistory(id)).map(({ createdAt }) => createdAt.toISOString());
  expect(await days(old)).toEqual([moved, "2027-01-01T21:59:59.000Z", "2027-01-01T21:59:59.000Z"]);
  expect(await days(later)).toEqual(["2027-01-01T22:00:00.000Z"]);
  expect(await days(stock)).toEqual([]);
});
