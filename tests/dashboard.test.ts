import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDashboardService } from "../src/modules/dashboard/app/get-dashboard";
import { createCatalogService, createInventoryService } from "../src/modules/inventory/app";
import { createCancelOrderService } from "../src/modules/orders/app/cancel-order";
import { createOrderStatusService } from "../src/modules/orders/app/change-status";
import { createOrdersWriteService } from "../src/modules/orders/app/write";
import { assertBatchInvariant, seedComponent, seedStore } from "./helpers/inventory-fixtures";
import { seedOrderRow, seedSourceRow } from "./helpers/orders-fixtures";
import { makeTestDb, type TestDb } from "./helpers/test-db";

describe("dashboard read model", () => {
  let t: TestDb;
  const clock = () => new Date("2026-12-24T12:00:00.000Z");
  const dash = () => createDashboardService({ db: t.db });
  const inv = () => createInventoryService({ db: t.db, now: clock });
  const cat = () => createCatalogService({ db: t.db, now: clock });
  const write = () => createOrdersWriteService({ db: t.db, now: clock });
  const status = () => createOrderStatusService({ db: t.db, now: clock });
  const cancel = () => createCancelOrderService({ db: t.db, now: clock });

  beforeEach(() => {
    t = makeTestDb();
    seedComponent(t.db, "fan", "Кулер");
    seedComponent(t.db, "ctl", "Контролер");
    seedComponent(t.db, "psu", "Блок живлення");
    seedStore(t.db, "shop");
    seedSourceRow(t.db, "prom", "Prom");
  });
  afterEach(() => {
    assertBatchInvariant(t.db);
    t.cleanup();
  });

  const batch = (componentId: string, quantity: number, unitPriceKop: number) =>
    inv().addBatch({ componentId, storeId: "shop", purchaseDate: "2026-12-01", quantity, unitPriceKop });
  const order = (componentId: string, quantity: number, saleAmount: string) =>
    write().createOrder({ sourceId: "prom", items: [{ componentId, quantity }], printWeight: "0", saleAmount }).orderId;

  it("review G3 (AC-36, AC-64): an archived component is not listed as running low", () => {
    batch("fan", 2, 8500);
    batch("ctl", 1, 5000);
    t.db.$client.prepare("UPDATE components SET low_stock_threshold = 3 WHERE id IN ('fan', 'ctl')").run();
    expect(dash().getDashboard().lowStock.map((l) => l.componentId).sort()).toEqual(["ctl", "fan"]);
    t.db.$client.prepare("UPDATE components SET archived_at = ? WHERE id = 'ctl'").run("2026-12-20T00:00:00.000Z");
    expect(dash().getDashboard().lowStock.map((l) => l.componentId)).toEqual(["fan"]);
  });

  it("AC-34: remaining per component, purchased from all batches, sold without cancelled, paid on its own line", () => {
    batch("fan", 10, 8500);
    batch("psu", 4, 30000);
    seedOrderRow(t.db, { id: "imp", number: 90, sourceId: "prom", origin: "imported", saleKop: 50000, paid: true });
    t.db.$client.prepare("INSERT INTO batches (id, component_id, store_id, purchase_date, initial_quantity, unit_price_kop, consumed_before_import, created_at, updated_at) VALUES ('ib', 'ctl', NULL, '2026-01-01', 3, 1000, 1, 'x', 'x')").run();
    const a = order("fan", 2, "1000");
    const b = order("psu", 1, "2000");
    status().setPayment(a, true);

    const d = dash().getDashboard();
    expect(d.stock.find((s) => s.componentId === "fan")).toMatchObject({ name: "Кулер", remaining: 8 });
    expect(d.stock.find((s) => s.componentId === "psu")?.remaining).toBe(3);
    expect(d.stock.find((s) => s.componentId === "ctl")?.remaining).toBe(2);
    expect(d.purchasedKop).toBe(10 * 8500 + 4 * 30000 + 3 * 1000);
    expect(d.soldKop).toBe(50000 + 100000 + 200000);
    expect(d.paidKop).toBe(50000 + 100000);
    expect(b).toBeTruthy();
  });

  it("AC-35: preset 3 fans + controller + PSU with 10 / 5 / 2 in stock → 2 kits, the PSU limits", () => {
    batch("fan", 10, 100);
    batch("ctl", 5, 100);
    batch("psu", 2, 100);
    const preset = cat().createPreset({
      name: "Стандарт",
      items: [{ componentId: "fan", quantity: 3 }, { componentId: "ctl", quantity: 1 }, { componentId: "psu", quantity: 1 }],
    }).id;
    const kit = dash().getDashboard().kits.find((k) => k.presetId === preset)!;
    expect(kit).toMatchObject({ name: "Стандарт", kits: 2, limitingComponent: { componentId: "psu", name: "Блок живлення" } });
  });

  it("does not show an archived preset", () => {
    batch("fan", 10, 100);
    const preset = cat().createPreset({ name: "Старий", items: [{ componentId: "fan", quantity: 1 }] }).id;
    cat().archivePreset(preset);
    expect(dash().getDashboard().kits).toEqual([]);
  });

  it("AC-36 / AC-66: low when the remainder is below or equal to the threshold, never without a threshold", () => {
    batch("psu", 2, 100);
    batch("fan", 3, 100);
    batch("ctl", 1, 100);
    cat().setThreshold("psu", 3);
    cat().setThreshold("fan", 3);
    const low = dash().getDashboard().lowStock;
    expect(low.map((l) => [l.componentId, l.remaining, l.threshold]).sort()).toEqual([["fan", 3, 3], ["psu", 2, 3]]);
  });

  it("AC-37: a cancelled order with a loss is not in 'sold' and the loss is not shown", () => {
    batch("fan", 5, 100);
    const kept = order("fan", 1, "1000");
    const gone = order("fan", 1, "5000");
    cancel().cancelOrder(gone);
    cancel().setLoss(gone, "150");
    const d = dash().getDashboard();
    expect(d.soldKop).toBe(100000);
    expect(JSON.stringify(d)).not.toContain("15000");
    expect(kept).toBeTruthy();
  });

  it("an empty system gives zeros and empty lists", () => {
    const empty = makeTestDb();
    try {
      expect(createDashboardService({ db: empty.db }).getDashboard()).toEqual({
        stock: [],
        purchasedKop: 0,
        soldKop: 0,
        paidKop: 0,
        kits: [],
        lowStock: [],
      });
    } finally {
      empty.cleanup();
    }
  });
});
