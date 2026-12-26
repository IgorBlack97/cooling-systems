import { afterAll, beforeEach, expect, test } from "vitest";
import { listCardOrders } from "@/modules/orders";
import { getPool } from "@/shared/db";
import { makeOrder, resetDatabase } from "./fixtures";

beforeEach(resetDatabase);
afterAll(async () => {
  await getPool().end();
});

test("lists every order, deleted ones too, with only what a card needs", async () => {
  const changed = "2026-12-01 10:00:00";
  const first = await makeOrder({ kit_name: "Kit", customer_name: "Test Buyer", updated_at: changed });
  const second = await makeOrder({ status: "cancelled", deleted_at: changed, updated_at: changed });

  const at = new Date("2026-12-01T10:00:00Z");
  expect(await listCardOrders()).toEqual([
    { id: first, status: "accepted", ttn: "TEST-1", kitName: "Kit", paidAt: null, deletedAt: null, updatedAt: at },
    { id: second, status: "cancelled", ttn: "TEST-1", kitName: null, paidAt: null, deletedAt: at, updatedAt: at },
  ]);
});
