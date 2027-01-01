import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { cancelOrder, deleteOrder, listOrderFacts, setOrderPaid, setOrderStatus } from "@/modules/orders";
import { listBatchFacts, listPartFacts } from "@/modules/inventory";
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
  expect(await listBatchFacts()).toMatchObject([{ kind: "cooler", quantity: 40, remaining: 39, writtenOff: false, priceAmount: "5213.00" }]);
});
