import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCatalogService, createInventoryService } from "../src/modules/inventory/app";
import { createOrdersWriteService } from "../src/modules/orders/app/write";
import { createSettingsService } from "../src/modules/orders/app/settings";
import { AppError } from "../src/shared/errors";
import { assertBatchInvariant, seedComponent, seedStore } from "./helpers/inventory-fixtures";
import { seedOrderRow, seedSourceRow } from "./helpers/orders-fixtures";
import { makeTestDb, type TestDb } from "./helpers/test-db";

describe("create order", () => {
  let t: TestDb;
  const clock = () => new Date("2026-12-24T12:00:00.000Z");
  const write = () => createOrdersWriteService({ db: t.db, now: clock });
  const inv = () => createInventoryService({ db: t.db, now: clock });
  const cat = () => createCatalogService({ db: t.db, now: clock });
  const settings = () => createSettingsService({ db: t.db, now: clock });

  beforeEach(() => {
    t = makeTestDb();
    seedComponent(t.db, "fan", "Кулер");
    seedComponent(t.db, "psu", "Блок живлення");
    seedStore(t.db, "shop");
    seedSourceRow(t.db, "prom", "Prom");
  });
  afterEach(() => {
    assertBatchInvariant(t.db);
    t.cleanup();
  });

  const errorOf = (fn: () => unknown): AppError => {
    try {
      fn();
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      return e as AppError;
    }
    throw new Error("expected an AppError");
  };
  const batch = (componentId: string, quantity: number, unitPriceKop: number, purchaseDate = "2026-12-01") =>
    inv().addBatch({ componentId, storeId: "shop", purchaseDate, quantity, unitPriceKop }).batchId;
  const input = (over: Record<string, unknown> = {}) => ({
    sourceId: "prom",
    items: [{ componentId: "fan", quantity: 1 }],
    printWeight: "0",
    saleAmount: "1700",
    taxExempt: false,
    ...over,
  });
  const count = (table: string) => (t.db.$client.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
  const orderRow = (id: string) =>
    t.db.$client.prepare("SELECT * FROM orders WHERE id = ?").get(id) as Record<string, number | string | null>;

  describe("AC-08 happy path", () => {
    it("takes 2 from the older and 1 from the newer batch, costs 265 UAH, numbers the order", () => {
      const older = batch("fan", 2, 8500);
      const newer = batch("fan", 10, 9500, "2026-12-05");
      const { orderId, orderNumber } = write().createOrder(input({ items: [{ componentId: "fan", quantity: 3 }] }));
      expect(orderNumber).toBe(1);

      const allocations = t.db.$client.prepare("SELECT batch_id, quantity, unit_price_kop FROM allocations WHERE order_id = ? ORDER BY id").all(orderId);
      expect(allocations).toEqual([
        { batch_id: older, quantity: 2, unit_price_kop: 8500 },
        { batch_id: newer, quantity: 1, unit_price_kop: 9500 },
      ]);
      const row = orderRow(orderId);
      expect(row).toMatchObject({ cost_kop: 26500, print_cost_kop: 0, sale_amount_kop: 170000 });
      expect(row.net_profit_kop).toBe(158100 - 26500);
      expect(row.payout_kop).toBe(158100 - 26500 - 10000);
      const stock = inv().getStock().components.find((c) => c.componentId === "fan")!;
      expect(stock.batches.map((b) => b.remaining)).toEqual([0, 9]);
    });

    it("creates an unpaid, not shipped, system order with its kit and a payout that is not yet due", () => {
      batch("fan", 5, 8500);
      const { orderId } = write().createOrder(input({ items: [{ componentId: "fan", quantity: 2 }], customerName: " Іван ", trackingNumber: " 2045 " }));
      expect(orderRow(orderId)).toMatchObject({
        origin: "system",
        payment_status: "unpaid",
        delivery_status: "not_shipped",
        cancelled_at: null,
        customer_name: "Іван",
        tracking_number: "2045",
        source_id: "prom",
      });
      expect(t.db.$client.prepare("SELECT component_id, quantity FROM order_items WHERE order_id = ?").all(orderId)).toEqual([
        { component_id: "fan", quantity: 2 },
      ]);
      expect(t.db.$client.prepare("SELECT due_kop, given_kop, is_given FROM payouts WHERE order_id = ?").all(orderId)).toEqual([
        { due_kop: 0, given_kop: 0, is_given: 0 },
      ]);
    });

    it("numbers after the largest issued number, imported orders included", () => {
      batch("fan", 5, 100);
      seedOrderRow(t.db, { id: "imp", number: 50, sourceId: "prom", origin: "imported" });
      expect(write().createOrder(input()).orderNumber).toBe(51);
      expect(write().createOrder(input()).orderNumber).toBe(52);
    });

    it("keeps the empty fields empty", () => {
      batch("fan", 5, 100);
      const { orderId } = write().createOrder(input({ customerName: "  ", trackingNumber: "" }));
      expect(orderRow(orderId)).toMatchObject({ customer_name: null, tracking_number: null });
    });

    it("costs by the manually chosen batch (AC-11 passed through)", () => {
      batch("fan", 5, 8500);
      const newer = batch("fan", 5, 9500, "2026-12-09");
      const { orderId } = write().createOrder(input({ items: [{ componentId: "fan", quantity: 2, picks: [{ batchId: newer, quantity: 2 }] }] }));
      expect(orderRow(orderId).cost_kop).toBe(19000);
    });

    it("rejects an incomplete manual pick and writes nothing", () => {
      const one = batch("fan", 1, 100);
      batch("fan", 5, 100, "2026-12-09");
      expect(errorOf(() => write().createOrder(input({ items: [{ componentId: "fan", quantity: 3, picks: [{ batchId: one, quantity: 1 }] }] }))).code).toBe("stock.insufficient");
      expect(count("orders")).toBe(0);
      expect(count("allocations")).toBe(0);
    });

    it("tax-exempt orders use coefficient 1 and remember the flag (AC-19)", () => {
      batch("fan", 5, 80000);
      const { orderId } = write().createOrder(input({ taxExempt: true }));
      expect(orderRow(orderId)).toMatchObject({ tax_exempt: 1, net_profit_kop: 170000 - 80000, tax_coeff_hundredths: 93 });
    });
  });

  describe("AC-09 required fields", () => {
    beforeEach(() => {
      batch("fan", 5, 100);
    });
    const nothingWritten = () => {
      expect(count("orders")).toBe(0);
      expect(count("allocations")).toBe(0);
      expect(count("payouts")).toBe(0);
    };

    it("names the missing source", () => {
      expect(errorOf(() => write().createOrder(input({ sourceId: "" }))).code).toBe("validation.source");
      expect(errorOf(() => write().createOrder(input({ sourceId: undefined }))).code).toBe("validation.source");
      expect(errorOf(() => write().createOrder(input({ sourceId: "ghost" }))).code).toBe("validation.source");
      nothingWritten();
    });

    it("names the missing sale amount", () => {
      expect(errorOf(() => write().createOrder(input({ saleAmount: "" }))).code).toBe("validation.sale_amount");
      expect(errorOf(() => write().createOrder(input({ saleAmount: undefined }))).code).toBe("validation.sale_amount");
      nothingWritten();
    });

    it("names the missing kit", () => {
      expect(errorOf(() => write().createOrder(input({ items: [] }))).code).toBe("validation.items");
      nothingWritten();
    });

    it("refuses an archived source", () => {
      seedSourceRow(t.db, "old", "Old");
      t.db.$client.prepare("UPDATE order_sources SET archived_at = 'x' WHERE id = 'old'").run();
      expect(errorOf(() => write().createOrder(input({ sourceId: "old" }))).code).toBe("validation.source");
    });

    it("refuses bad quantities, repeated and unknown components", () => {
      expect(errorOf(() => write().createOrder(input({ items: [{ componentId: "fan", quantity: 0 }] }))).code).toBe("validation.quantity");
      expect(errorOf(() => write().createOrder(input({ items: [{ componentId: "fan", quantity: 1.5 }] }))).code).toBe("validation.quantity");
      expect(errorOf(() => write().createOrder(input({ items: [{ componentId: "fan", quantity: 1 }, { componentId: "fan", quantity: 1 }] }))).code).toBe("validation.items");
      expect(errorOf(() => write().createOrder(input({ items: [{ componentId: "nope", quantity: 1 }] }))).code).toBe("validation.component");
      nothingWritten();
    });
  });

  describe("AC-75 / AC-15 numbers", () => {
    beforeEach(() => {
      batch("fan", 5, 100);
    });
    it.each(["abc", "-1", "1,234", "1e3"])("blocks sale amount %j", (saleAmount) => {
      expect(errorOf(() => write().createOrder(input({ saleAmount }))).code).toBe("validation.sale_amount");
      expect(count("orders")).toBe(0);
    });

    it("allows a sale amount of zero", () => {
      const { orderId } = write().createOrder(input({ saleAmount: "0" }));
      expect(orderRow(orderId).sale_amount_kop).toBe(0);
    });

    it.each(["120,55", "-1", "abc"])("blocks print weight %j", (printWeight) => {
      expect(errorOf(() => write().createOrder(input({ printWeight }))).code).toBe("validation.print_weight");
    });
  });

  describe("AC-10 shortage rolls everything back", () => {
    it("blocks the order, tells how many are missing and changes nothing", () => {
      batch("psu", 2, 5000);
      const err = errorOf(() => write().createOrder(input({ items: [{ componentId: "psu", quantity: 3 }] })));
      expect(err.code).toBe("stock.insufficient");
      expect(err.message).toContain("1");
      expect(count("orders")).toBe(0);
      expect(count("payouts")).toBe(0);
      expect(count("allocations")).toBe(0);
      expect(inv().getStock().components.find((c) => c.componentId === "psu")!.remaining).toBe(2);
    });

    it("undoes the first item when the second one is short", () => {
      batch("fan", 5, 100);
      batch("psu", 1, 100);
      errorOf(() => write().createOrder(input({ items: [{ componentId: "fan", quantity: 2 }, { componentId: "psu", quantity: 2 }] })));
      expect(count("allocations")).toBe(0);
      expect(inv().getStock().components.find((c) => c.componentId === "fan")!.remaining).toBe(5);
    });

    it("does not burn an order number on a failed attempt", () => {
      batch("fan", 5, 100);
      errorOf(() => write().createOrder(input({ items: [{ componentId: "fan", quantity: 9 }] })));
      expect(write().createOrder(input()).orderNumber).toBe(1);
    });
  });

  describe("AC-14 preset and print cost", () => {
    it("fills from a preset, lets the owner change a quantity and prices the print at 0,60 UAH/g", () => {
      batch("fan", 10, 8500);
      batch("psu", 5, 5000);
      const preset = cat().createPreset({
        name: "3 кулери й блок живлення",
        items: [{ componentId: "fan", quantity: 3 }, { componentId: "psu", quantity: 1 }],
      }).id;
      settings().saveSettings({ taxCoeff: "0,93", pricePerGram: "0,60" });

      const kit = cat().getPresetComposition(preset).map((l) => ({ componentId: l.componentId, quantity: l.componentId === "fan" ? 4 : l.quantity }));
      const preview = write().previewOrder(input({ items: kit, printWeight: "120" }));
      expect(preview.printCostKop).toBe(7200);

      const { orderId } = write().createOrder(input({ items: kit, printWeight: "120" }));
      expect(orderRow(orderId)).toMatchObject({ print_cost_kop: 7200, print_weight_dg: 1200, price_per_gram_kop: 60 });
      expect(t.db.$client.prepare("SELECT component_id, quantity FROM order_items WHERE order_id = ? ORDER BY component_id").all(orderId)).toEqual([
        { component_id: "fan", quantity: 4 },
        { component_id: "psu", quantity: 1 },
      ]);
    });
  });

  describe("AC-16 kit copy", () => {
    it("keeps the saved kit when the preset changes later", () => {
      batch("fan", 10, 100);
      batch("psu", 10, 100);
      const preset = cat().createPreset({ name: "Набір", items: [{ componentId: "fan", quantity: 3 }] }).id;
      const kit = cat().getPresetComposition(preset).map((l) => ({ componentId: l.componentId, quantity: l.quantity }));
      const { orderId } = write().createOrder(input({ items: kit }));
      cat().updatePreset(preset, { items: [{ componentId: "psu", quantity: 7 }] });
      expect(t.db.$client.prepare("SELECT component_id, quantity FROM order_items WHERE order_id = ?").all(orderId)).toEqual([
        { component_id: "fan", quantity: 3 },
      ]);
    });
  });

  describe("AC-47 / AC-49 snapshots", () => {
    it("new orders use the new coefficient, old orders keep 0,93", () => {
      batch("fan", 10, 0);
      const first = write().createOrder(input({ saleAmount: "1000" }));
      settings().saveSettings({ taxCoeff: "0,92", pricePerGram: "0" });
      const second = write().createOrder(input({ saleAmount: "1000" }));
      expect(orderRow(first.orderId)).toMatchObject({ tax_coeff_hundredths: 93, net_profit_kop: 93000 });
      expect(orderRow(second.orderId)).toMatchObject({ tax_coeff_hundredths: 92, net_profit_kop: 92000 });
    });

    it("new orders use the new price per gram, the print cost of old orders does not change", () => {
      batch("fan", 10, 0);
      settings().saveSettings({ taxCoeff: "0,93", pricePerGram: "0,60" });
      const first = write().createOrder(input({ printWeight: "120" }));
      settings().saveSettings({ taxCoeff: "0,93", pricePerGram: "0,70" });
      const second = write().createOrder(input({ printWeight: "120" }));
      expect(orderRow(first.orderId).print_cost_kop).toBe(7200);
      expect(orderRow(second.orderId).print_cost_kop).toBe(8400);
    });
  });

  describe("AC-65 numbers are never reused", () => {
    it("gives a new order a number above the cancelled 107", () => {
      batch("fan", 5, 100);
      seedOrderRow(t.db, { id: "c107", number: 107, sourceId: "prom", cancelled: true });
      expect(write().createOrder(input()).orderNumber).toBe(108);
    });
  });

  describe("previewOrder", () => {
    it("writes nothing and returns plan and money", () => {
      batch("fan", 2, 8500);
      batch("fan", 10, 9500, "2026-12-05");
      const preview = write().previewOrder(input({ items: [{ componentId: "fan", quantity: 3 }], saleAmount: "1700" }));
      expect(preview.items[0].lines.map((l) => l.quantity)).toEqual([2, 1]);
      expect(preview).toMatchObject({ allocationsCostKop: 26500, costKop: 26500, netProfitKop: 131600, payoutKop: 121600, payoutBelowThreshold: false });
      expect(count("orders")).toBe(0);
      expect(count("allocations")).toBe(0);
    });

    it("warns when the profit is under 100 UAH and the payout is zero (AC-26)", () => {
      batch("fan", 2, 0);
      const preview = write().previewOrder(input({ saleAmount: "60", taxExempt: true }));
      expect(preview).toMatchObject({ netProfitKop: 6000, payoutKop: 0, payoutBelowThreshold: true });
    });

    it("reports a shortage instead of throwing, so the form can show what is missing", () => {
      batch("psu", 2, 5000);
      const preview = write().previewOrder(input({ items: [{ componentId: "psu", quantity: 3 }] }));
      expect(preview.items[0].error?.code).toBe("stock.insufficient");
      expect(preview.items[0].lines).toEqual([]);
    });

    it("suggests a top-up for an incomplete manual pick (AC-12)", () => {
      const one = batch("fan", 1, 100);
      const five = batch("fan", 5, 100, "2026-12-09");
      const preview = write().previewOrder(input({ items: [{ componentId: "fan", quantity: 3, picks: [{ batchId: one, quantity: 1 }] }] }));
      expect(preview.items[0]).toMatchObject({ missing: 2 });
      expect(preview.items[0].topUp.map((l) => [l.batchId, l.quantity])).toEqual([[five, 2]]);
    });

    it("still validates the numbers", () => {
      batch("fan", 2, 0);
      expect(errorOf(() => write().previewOrder(input({ saleAmount: "x" }))).code).toBe("validation.sale_amount");
    });
  });
});
