import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runImport, type ImportConfig } from "../src/modules/import/app/run-import";
import { createCancelOrderService } from "../src/modules/orders/app/cancel-order";
import { createOrdersReadService } from "../src/modules/orders/app/read";
import { createOrdersWriteService } from "../src/modules/orders/app/write";
import { allocationsOf, assertInvariants, remainingByBatch } from "./helpers/assert-invariants";
import { makeXlsx, type TestCell } from "./helpers/make-xlsx";
import { makeTestDb, type TestDb } from "./helpers/test-db";

const GREEN = "FF00FF00";
const YELLOW = "FFFFFF00"; // a row that still has stock

/** AC-42: stock that came with the transfer is sold by FIFO, never by the rules of the old sheet. */
describe("import, then a new order", () => {
  let t: TestDb;
  let dir: string;
  const clock = () => new Date("2026-12-24T12:00:00.000Z");

  beforeEach(() => {
    t = makeTestDb();
    dir = mkdtempSync(join(tmpdir(), "import-order-"));
  });
  afterEach(() => {
    t.cleanup();
    rmSync(dir, { recursive: true, force: true });
  });

  // Synthetic data only. Cooler: 10 bought at 85,00 with 2 left (8 consumed before the import), then 10 at 95,50 with 4 left.
  // The sheet has no purchase dates, so the batches are ordered by their rows (the import reports it): the upper row is the older batch.
  const cells: Record<string, TestCell> = {
    D7: { v: "Кулер A", fill: YELLOW },
    E7: "Prom",
    F7: 10,
    G7: 85,
    I7: 2,
    D8: { v: "Кулер A", fill: YELLOW },
    E8: "Prom",
    F8: 10,
    G8: 95.5,
    I8: 4,
    AY7: { v: 101, fill: GREEN },
    AZ7: "Комплект 1",
    BA7: "ОЛХ",
    BH7: 800,
    BI7: 1700,
    BJ7: 781,
  };
  const totals = { ordersCount: 1, saleTotalKop: 170000, costTotalKop: 80000, owedToFatherKop: 0 };
  const config: ImportConfig = {
    expect: totals,
    colorRules: {
      [GREEN]: { payment: "paid", delivery: "received", payoutGiven: true },
      [YELLOW]: { payment: "unpaid", delivery: "shipped", payoutGiven: false },
    },
  };

  function transfer() {
    const path = join(dir, "synthetic.xlsx");
    writeFileSync(path, makeXlsx([{ name: "Замовлення", cells }, { name: "Аналіз", cells: { D3: "1 комплект" } }], { deflate: true }));
    return runImport({ db: t.db, file: path, write: true, config, now: clock });
  }
  const coolerId = () => (t.db.$client.prepare("SELECT id FROM components WHERE name = 'Кулер A'").get() as { id: string }).id;
  const batchAt = (priceKop: number) => (t.db.$client.prepare("SELECT id FROM batches WHERE unit_price_kop = ?").get(priceKop) as { id: string }).id;
  const newOrder = (quantity: number) =>
    createOrdersWriteService({ db: t.db, now: clock }).createOrder({
      sourceId: (t.db.$client.prepare("SELECT id FROM order_sources LIMIT 1").get() as { id: string }).id,
      items: [{ componentId: coolerId(), quantity }],
      printWeight: "0",
      saleAmount: "1000",
    });

  it("takes the transferred batches oldest first, counting what was consumed before the import", () => {
    transfer();
    assertInvariants(t.db);
    const old = batchAt(8500);
    const recent = batchAt(9550);
    expect(remainingByBatch(t.db)).toEqual({ [old]: 2, [recent]: 4 });

    const placed = newOrder(5);
    assertInvariants(t.db);
    expect(allocationsOf(t.db, placed.orderId)).toEqual({ [old]: 2, [recent]: 3 });
    expect(createOrdersReadService({ db: t.db }).getOrder(placed.orderId).costKop).toBe(2 * 8500 + 3 * 9550);
    expect(remainingByBatch(t.db)).toEqual({ [old]: 0, [recent]: 1 });
  });

  it("the stock stays consistent when the new order is cancelled: the pieces go back to the transferred batches", () => {
    transfer();
    const before = remainingByBatch(t.db);
    const placed = newOrder(5);
    createCancelOrderService({ db: t.db, now: clock }).cancelOrder(placed.orderId);
    assertInvariants(t.db);
    expect(remainingByBatch(t.db)).toEqual(before);
  });

  it("the transferred order keeps its number and its written money, and the new one follows it", () => {
    transfer();
    const placed = newOrder(1);
    expect(placed.orderNumber).toBe(102);
    const imported = t.db.$client.prepare("SELECT cost_kop AS cost, net_profit_kop AS net, payout_kop AS payout FROM orders WHERE order_number = 101").get();
    expect(imported).toEqual({ cost: 80000, net: 78100, payout: expect.any(Number) });
    assertInvariants(t.db);
  });
});
