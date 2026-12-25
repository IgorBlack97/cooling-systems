import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createInventoryService } from "../src/modules/inventory/app";
import { createPayoutsService } from "../src/modules/payouts/app";
import { runInTransaction } from "../src/shared/db/unit-of-work";
import { createOrdersWriteService } from "../src/modules/orders/app/write";
import { AppError } from "../src/shared/errors";
import { assertBatchInvariant, seedComponent, seedStore } from "./helpers/inventory-fixtures";
import { seedOrderRow, seedSourceRow } from "./helpers/orders-fixtures";
import { makeTestDb, type TestDb } from "./helpers/test-db";

describe("edit order", () => {
  let t: TestDb;
  const clock = () => new Date("2026-12-24T12:00:00.000Z");
  const write = () => createOrdersWriteService({ db: t.db, now: clock });
  const inv = () => createInventoryService({ db: t.db, now: clock });
  const pay = () => createPayoutsService({ db: t.db, now: clock });

  beforeEach(() => {
    t = makeTestDb();
    seedComponent(t.db, "fan", "Кулер");
    seedComponent(t.db, "psu", "Блок живлення");
    seedStore(t.db, "shop");
    seedSourceRow(t.db, "prom", "Prom");
    seedSourceRow(t.db, "olx", "OLX");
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
  const create = (over: Record<string, unknown> = {}) =>
    write().createOrder({ sourceId: "prom", items: [{ componentId: "fan", quantity: 1 }], printWeight: "0", saleAmount: "1700", ...over });
  const row = (id: string) => t.db.$client.prepare("SELECT * FROM orders WHERE id = ?").get(id) as Record<string, number | string | null>;
  const payoutRow = (orderId: string) =>
    t.db.$client.prepare("SELECT due_kop AS due, given_kop AS given, is_given AS isGiven FROM payouts WHERE order_id = ?").get(orderId) as {
      due: number;
      given: number;
      isGiven: number;
    };
  const allocations = (orderId: string) =>
    t.db.$client
      .prepare("SELECT batch_id AS batchId, quantity, unit_price_kop AS price, released_at IS NOT NULL AS released FROM allocations WHERE order_id = ? ORDER BY id")
      .all(orderId) as { batchId: string; quantity: number; price: number; released: number }[];
  const setStatus = (id: string, patch: { delivery?: string; paid?: boolean }) => {
    if (patch.delivery) t.db.$client.prepare("UPDATE orders SET delivery_status = ? WHERE id = ?").run(patch.delivery, id);
    if (patch.paid !== undefined) {
      t.db.$client.prepare("UPDATE orders SET payment_status = ? WHERE id = ?").run(patch.paid ? "paid" : "unpaid", id);
      const o = row(id);
      runInTransaction(t.db, (uow) => pay().syncDue(uow, { orderId: id, payoutKop: o.payout_kop as number, paid: patch.paid as boolean, cancelled: false }));
    }
  };

  describe("previewOrder while editing (AC-68)", () => {
    const kit = (quantity: number) => ({ sourceId: "prom", items: [{ componentId: "fan", quantity }], printWeight: "0", saleAmount: "1700" });

    it("proposes FIFO as if the order's own pieces were back on the shelf: 3 → 4 fans is 2×85 + 2×95 = 360 UAH", () => {
      const older = batch("fan", 2, 8500);
      const newer = batch("fan", 10, 9500, "2026-12-05");
      const { orderId } = create({ items: [{ componentId: "fan", quantity: 3 }] });

      // Without the order id the oldest batch looks empty, which is not what saving would do.
      expect(write().previewOrder(kit(4)).allocationsCostKop).toBe(38000);

      const preview = write().previewOrder(kit(4), { editingOrderId: orderId });
      expect(preview.allocationsCostKop).toBe(36000);
      expect(preview.items[0].lines.map((l) => [l.batchId, l.quantity])).toEqual([[older, 2], [newer, 2]]);
      // Saving gives exactly what the preview showed.
      write().updateOrder(orderId, { items: [{ componentId: "fan", quantity: 4 }] });
      expect(row(orderId).cost_kop).toBe(36000);
    });

    it("review G6 (AC-21, AC-68): an edit that keeps the kit shows the cost of the batches the order really has, even if chosen by hand", () => {
      batch("fan", 5, 8500);
      const newer = batch("fan", 5, 9500, "2026-12-05");
      const { orderId } = create({ items: [{ componentId: "fan", quantity: 1, picks: [{ batchId: newer, quantity: 1 }] }] });
      expect(row(orderId).cost_kop).toBe(9500);
      const preview = write().previewOrder(kit(1), { editingOrderId: orderId });
      expect(preview.allocationsCostKop).toBe(9500);
      expect(preview.items[0].lines.map((l) => [l.batchId, l.quantity])).toEqual([[newer, 1]]);
      // Saving without touching the kit gives what the preview showed.
      write().updateOrder(orderId, { items: [{ componentId: "fan", quantity: 1 }], saleAmount: "1800" });
      expect(row(orderId).cost_kop).toBe(9500);
    });

    it("review G6 (AC-10, AC-11): the preview says when it is incomplete, so no profit is shown for a shortage or a manual choice of nothing", () => {
      batch("fan", 2, 8500);
      const ok = write().previewOrder(kit(1));
      expect(ok.incomplete).toBe(false);
      expect(write().previewOrder(kit(5)).incomplete).toBe(true); // more than the stock
      const none = write().previewOrder({ ...kit(1), items: [{ componentId: "fan", quantity: 1, picks: [] }] });
      expect(none.items[0]).toMatchObject({ missing: 1, lines: [] });
      expect(none.incomplete).toBe(true);
    });

    it("review G6 (AC-11): saving a manual choice of nothing is refused, it does not fall back to FIFO", () => {
      batch("fan", 2, 8500);
      expect(errorOf(() => create({ items: [{ componentId: "fan", quantity: 1, picks: [] }] })).code).toBe("stock.insufficient");
      expect(inv().getStock().components.find((c) => c.componentId === "fan")!.remaining).toBe(2);
    });

    it("frees only that order's pieces, never another order's, and writes nothing", () => {
      batch("fan", 2, 8500);
      batch("fan", 10, 9500, "2026-12-05");
      batch("psu", 5, 100);
      create({ items: [{ componentId: "fan", quantity: 3 }] });
      const other = create({ items: [{ componentId: "psu", quantity: 1 }] }).orderId;

      // Editing the power-supply order does not give the first order's fans back.
      expect(write().previewOrder(kit(4), { editingOrderId: other }).allocationsCostKop).toBe(38000);
      expect(allocations(other).filter((a) => !a.released)).toHaveLength(1);
      expect(inv().getStock().components.find((c) => c.componentId === "fan")!.remaining).toBe(9);
    });
  });

  describe("edit previews use what the order already has (AC-67)", () => {
    it("an edit preview prices the print with the order's own price per gram, not today's setting", () => {
      batch("fan", 5, 8500);
      const { orderId } = create({ printWeight: "100" });
      t.db.$client.prepare("UPDATE settings SET price_per_gram_kop = 500 WHERE id = 1").run();
      const kit = { sourceId: "prom", items: [{ componentId: "fan", quantity: 1 }], printWeight: "100", saleAmount: "1700" };
      expect(write().previewOrder(kit).printCostKop).toBe(50000); // 100 g × today's 5,00 ₴
      expect(write().previewOrder(kit, { editingOrderId: orderId }).printCostKop).toBe(row(orderId).print_cost_kop); // 100 g × the order's own 0,00 ₴
    });

    it("an unknown order id is refused", () => {
      expect(errorOf(() => write().previewOrder({ sourceId: "prom", items: [{ componentId: "fan", quantity: 1 }], printWeight: "0", saleAmount: "1" }, { editingOrderId: "nope" })).code).toBe("order.not_found");
    });

    it("after shipping only the sale amount and the tax flag move: cost stays, 1 500 UAH gives profit 595 and payout 495", () => {
      batch("fan", 1, 80000);
      const { orderId } = create({ items: [{ componentId: "fan", quantity: 1 }], saleAmount: "1700" });
      setStatus(orderId, { delivery: "shipped" });
      const preview = write().previewFieldsEdit(orderId, { saleAmount: "1500", taxExempt: false });
      expect(preview).toMatchObject({ costKop: 80000, printCostKop: 0, netProfitKop: 59500, payoutKop: 49500, payoutBelowThreshold: false });
      expect(write().previewFieldsEdit(orderId, { saleAmount: "1500", taxExempt: true })).toMatchObject({ netProfitKop: 70000, payoutKop: 60000 });
      expect(write().previewFieldsEdit(orderId, { saleAmount: "850", taxExempt: true })).toMatchObject({ netProfitKop: 5000, payoutKop: 0, payoutBelowThreshold: true });
      expect(row(orderId).sale_amount_kop).toBe(170000); // nothing was written
    });

    it("a bad amount is refused by the same message as saving", () => {
      batch("fan", 1, 100);
      const { orderId } = create();
      expect(errorOf(() => write().previewFieldsEdit(orderId, { saleAmount: "12,345", taxExempt: false })).code).toBe("validation.sale_amount");
    });
  });

  describe("AC-68 / AC-21 changing the kit before shipping", () => {
    it("returns the old pieces to the same batches and re-allocates 4 fans FIFO: 2×85 + 2×95 = 360 UAH", () => {
      const older = batch("fan", 2, 8500);
      const newer = batch("fan", 10, 9500, "2026-12-05");
      const { orderId } = create({ items: [{ componentId: "fan", quantity: 3 }] });
      expect(allocations(orderId).map((a) => [a.batchId, a.quantity])).toEqual([[older, 2], [newer, 1]]);

      write().updateOrder(orderId, { items: [{ componentId: "fan", quantity: 4 }] });

      const all = allocations(orderId);
      expect(all.filter((a) => a.released).map((a) => [a.batchId, a.quantity])).toEqual([[older, 2], [newer, 1]]);
      expect(all.filter((a) => !a.released).map((a) => [a.batchId, a.quantity, a.price])).toEqual([[older, 2, 8500], [newer, 2, 9500]]);
      expect(row(orderId).cost_kop).toBe(36000);
      expect(inv().getStock().components.find((c) => c.componentId === "fan")!.batches.map((b) => b.remaining)).toEqual([0, 8]);
    });

    it("recalculates profit and payout, keeping the sale amount and the order number", () => {
      batch("fan", 10, 8500);
      const { orderId, orderNumber } = create({ items: [{ componentId: "fan", quantity: 1 }] });
      write().updateOrder(orderId, { items: [{ componentId: "fan", quantity: 3 }] });
      expect(row(orderId)).toMatchObject({ cost_kop: 25500, net_profit_kop: 158100 - 25500, payout_kop: 158100 - 25500 - 10000, order_number: orderNumber });
    });

    it("rewrites the kit copy", () => {
      batch("fan", 10, 100);
      batch("psu", 10, 100);
      const { orderId } = create();
      write().updateOrder(orderId, { items: [{ componentId: "psu", quantity: 2 }] });
      expect(t.db.$client.prepare("SELECT component_id, quantity FROM order_items WHERE order_id = ?").all(orderId)).toEqual([
        { component_id: "psu", quantity: 2 },
      ]);
      expect(inv().getStock().components.find((c) => c.componentId === "fan")!.remaining).toBe(10);
    });

    it("drops the earlier manual batch choice and allocates FIFO from scratch (AC-68)", () => {
      const older = batch("fan", 5, 8500);
      const newer = batch("fan", 5, 9500, "2026-12-09");
      const { orderId } = create({ items: [{ componentId: "fan", quantity: 2, picks: [{ batchId: newer, quantity: 2 }] }] });
      expect(row(orderId).cost_kop).toBe(19000);
      write().updateOrder(orderId, { items: [{ componentId: "fan", quantity: 3 }] });
      expect(allocations(orderId).filter((a) => !a.released).map((a) => [a.batchId, a.quantity])).toEqual([[older, 3]]);
      expect(row(orderId).cost_kop).toBe(25500);
    });

    it("keeps a manual batch choice when the kit is resubmitted unchanged (e.g. only a field was edited)", () => {
      batch("fan", 5, 8500);
      const newer = batch("fan", 5, 9500, "2026-12-09");
      const { orderId } = create({ items: [{ componentId: "fan", quantity: 2, picks: [{ batchId: newer, quantity: 2 }] }] });
      write().updateOrder(orderId, { items: [{ componentId: "fan", quantity: 2 }], customerName: "Іван" });
      expect(allocations(orderId).filter((a) => !a.released).map((a) => a.batchId)).toEqual([newer]);
    });

    it("lets the owner choose a batch again when editing", () => {
      batch("fan", 5, 8500);
      const newer = batch("fan", 5, 9500, "2026-12-09");
      const { orderId } = create({ items: [{ componentId: "fan", quantity: 1 }] });
      write().updateOrder(orderId, { items: [{ componentId: "fan", quantity: 2, picks: [{ batchId: newer, quantity: 2 }] }] });
      expect(allocations(orderId).filter((a) => !a.released).map((a) => a.batchId)).toEqual([newer]);
    });

    it("keeps the old allocations active when the new kit does not fit", () => {
      batch("fan", 3, 100);
      const { orderId } = create({ items: [{ componentId: "fan", quantity: 2 }] });
      expect(errorOf(() => write().updateOrder(orderId, { items: [{ componentId: "fan", quantity: 9 }] })).code).toBe("stock.insufficient");
      expect(allocations(orderId).map((a) => [a.quantity, a.released])).toEqual([[2, 0]]);
      expect(t.db.$client.prepare("SELECT quantity FROM order_items WHERE order_id = ?").all(orderId)).toEqual([{ quantity: 2 }]);
      expect(row(orderId).cost_kop).toBe(200);
    });

    it("changing only the print weight recomputes the print cost with the order's own price, without touching stock", () => {
      batch("fan", 5, 8500);
      t.db.$client.prepare("UPDATE settings SET price_per_gram_kop = 60").run();
      const { orderId } = create({ printWeight: "100" });
      expect(row(orderId).print_cost_kop).toBe(6000);
      t.db.$client.prepare("UPDATE settings SET price_per_gram_kop = 90").run();
      write().updateOrder(orderId, { printWeight: "120" });
      expect(row(orderId)).toMatchObject({ print_weight_dg: 1200, print_cost_kop: 7200, price_per_gram_kop: 60, cost_kop: 8500 + 7200 });
      expect(allocations(orderId)).toHaveLength(1);
    });
  });

  describe("AC-22 after shipping", () => {
    it.each(["shipped", "received"])("blocks kit and weight changes when %s", (delivery) => {
      batch("fan", 5, 100);
      const { orderId } = create({ printWeight: "10" });
      setStatus(orderId, { delivery, paid: true });
      const before = row(orderId);
      expect(errorOf(() => write().updateOrder(orderId, { items: [{ componentId: "fan", quantity: 2 }] })).code).toBe("order.shipped_locked");
      expect(errorOf(() => write().updateOrder(orderId, { printWeight: "99" })).code).toBe("order.shipped_locked");
      expect(row(orderId)).toEqual(before);
    });

    it("does not count an unchanged kit and weight as a change", () => {
      batch("fan", 5, 100);
      const { orderId } = create({ items: [{ componentId: "fan", quantity: 2 }], printWeight: "10" });
      setStatus(orderId, { delivery: "shipped" });
      write().updateOrder(orderId, { items: [{ componentId: "fan", quantity: 2 }], printWeight: "10", trackingNumber: "T1" });
      expect(row(orderId).tracking_number).toBe("T1");
    });
  });

  describe("AC-67 fields after shipping", () => {
    it("recalculates 1 500 UAH → profit 595 / payout 495 and leaves kit, weight and cost alone", () => {
      batch("fan", 1, 80000);
      const { orderId } = create({ printWeight: "0" });
      setStatus(orderId, { delivery: "shipped" });
      expect(row(orderId).net_profit_kop).toBe(158100 - 80000);
      write().updateOrder(orderId, { saleAmount: "1500", trackingNumber: " 2045 ", customerName: "Іван" });
      expect(row(orderId)).toMatchObject({
        sale_amount_kop: 150000,
        net_profit_kop: 59500,
        payout_kop: 49500,
        cost_kop: 80000,
        print_weight_dg: 0,
        tracking_number: "2045",
        customer_name: "Іван",
      });
      expect(allocations(orderId)).toHaveLength(1);
      expect(payoutRow(orderId)).toMatchObject({ due: 0, given: 0 }); // unpaid: nothing due yet
    });

    it("applies the tax-exempt flag as coefficient 1 and removing it restores the stored coefficient", () => {
      batch("fan", 1, 80000);
      const { orderId } = create({ saleAmount: "1500" });
      write().updateOrder(orderId, { taxExempt: true });
      expect(row(orderId)).toMatchObject({ tax_exempt: 1, net_profit_kop: 70000, tax_coeff_hundredths: 93 });
      t.db.$client.prepare("UPDATE settings SET tax_coeff_hundredths = 50").run();
      write().updateOrder(orderId, { taxExempt: false });
      expect(row(orderId)).toMatchObject({ tax_exempt: 0, net_profit_kop: 59500, tax_coeff_hundredths: 93 });
    });

    it("changes the source", () => {
      batch("fan", 1, 100);
      const { orderId } = create();
      write().updateOrder(orderId, { sourceId: "olx" });
      expect(row(orderId).source_id).toBe("olx");
      expect(errorOf(() => write().updateOrder(orderId, { sourceId: "ghost" })).code).toBe("validation.source");
    });

    it("validates the numbers and changes nothing on error", () => {
      batch("fan", 1, 100);
      const { orderId } = create();
      const before = row(orderId);
      expect(errorOf(() => write().updateOrder(orderId, { saleAmount: "abc" })).code).toBe("validation.sale_amount");
      expect(errorOf(() => write().updateOrder(orderId, { printWeight: "1,55" })).code).toBe("validation.print_weight");
      expect(row(orderId)).toEqual(before);
    });
  });

  describe("AC-57 sale amount change with a given payout", () => {
    it("recalculates the payout to 495 and leaves the given 681 untouched; the 186 difference is a separate line", () => {
      batch("fan", 1, 80000);
      const { orderId } = create({ saleAmount: "1700" });
      setStatus(orderId, { paid: true });
      pay().markGiven({ orderId, payoutKop: row(orderId).payout_kop as number, paid: true, cancelled: false });
      expect(payoutRow(orderId)).toEqual({ due: 68100, given: 68100, isGiven: 1 });

      write().updateOrder(orderId, { saleAmount: "1500" });

      expect(row(orderId)).toMatchObject({ net_profit_kop: 59500, payout_kop: 49500 });
      expect(payoutRow(orderId)).toMatchObject({ due: 49500, given: 68100 });
      const view = pay().getPayouts([{ orderId, payoutKop: 49500, paid: true, cancelled: false }]);
      expect(view.balance).toEqual({ balanceKop: -18600, owedKop: 0, debtKop: 18600 });
      expect(view.adjustments.map((r) => r.orderId)).toEqual([orderId]);
    });

    it("keeps the payout due for a paid order and zero for an unpaid one", () => {
      batch("fan", 2, 80000);
      const paid = create({ saleAmount: "1700" });
      const unpaid = create({ saleAmount: "1700" });
      setStatus(paid.orderId, { paid: true });
      write().updateOrder(paid.orderId, { saleAmount: "1800" });
      write().updateOrder(unpaid.orderId, { saleAmount: "1800" });
      expect(payoutRow(paid.orderId).due).toBe(row(paid.orderId).payout_kop);
      expect(payoutRow(unpaid.orderId).due).toBe(0);
    });
  });

  describe("review G3 (AC-64, AC-67): an archived reference that is not changed does not block saving", () => {
    it("keeps editing an order whose source was archived afterwards, but refuses to move it to an archived source", () => {
      batch("fan", 2, 8500);
      const { orderId } = create({ sourceId: "olx" });
      t.db.$client.prepare("UPDATE order_sources SET archived_at = ? WHERE id IN ('olx', 'prom')").run("2026-12-20T00:00:00.000Z");
      write().updateOrder(orderId, { sourceId: "olx", trackingNumber: "TTN-1", saleAmount: "1800" });
      expect(row(orderId)).toMatchObject({ source_id: "olx", tracking_number: "TTN-1" });
      expect(errorOf(() => write().updateOrder(orderId, { sourceId: "prom" })).code).toBe("validation.source");
    });

    it("lets the quantity of another component change while the kit holds an archived component", () => {
      batch("fan", 5, 8500);
      batch("psu", 5, 4000);
      const { orderId } = create({ items: [{ componentId: "fan", quantity: 1 }, { componentId: "psu", quantity: 1 }] });
      t.db.$client.prepare("UPDATE components SET archived_at = ? WHERE id = 'psu'").run("2026-12-20T00:00:00.000Z");
      write().updateOrder(orderId, { items: [{ componentId: "fan", quantity: 2 }, { componentId: "psu", quantity: 1 }] });
      expect(allocations(orderId).filter((a) => !a.released).reduce((n, a) => n + a.quantity, 0)).toBe(3);
      const other = create({ items: [{ componentId: "fan", quantity: 1 }] }).orderId;
      expect(errorOf(() => write().updateOrder(other, { items: [{ componentId: "fan", quantity: 1 }, { componentId: "psu", quantity: 1 }] })).code).toBe("validation.component");
    });
  });

  describe("AC-52 imported orders", () => {
    it("blocks a kit change but allows tracking, customer and source, with cost and money left as transferred", () => {
      seedOrderRow(t.db, { id: "imp", number: 5, sourceId: "prom", origin: "imported", saleKop: 100000, netKop: 930, payoutKop: 0 });
      t.db.$client.prepare("UPDATE orders SET cost_kop = 20000 WHERE id = 'imp'").run();
      expect(errorOf(() => write().updateOrder("imp", { items: [{ componentId: "fan", quantity: 1 }] })).code).toBe("order.imported_locked");
      write().updateOrder("imp", { trackingNumber: "IMP-1", customerName: "Ольга" });
      expect(row("imp")).toMatchObject({
        origin: "imported",
        cost_kop: 20000,
        tax_coeff_hundredths: 93,
        net_profit_kop: 930,
        tracking_number: "IMP-1",
        customer_name: "Ольга",
      });
      expect(allocations("imp")).toEqual([]);
    });

    it("review G2 (AC-40, AC-51, AC-53): saving the form with the same amount leaves profit, payout and the given payout untouched", () => {
      seedOrderRow(t.db, { id: "imp", number: 5, sourceId: "prom", origin: "imported", paid: true, saleKop: 100000, netKop: 75000, payoutKop: 50000 });
      t.db.$client.prepare("UPDATE orders SET cost_kop = 20000, tax_coeff_hundredths = 91 WHERE id = 'imp'").run();
      const fact = { orderId: "imp", payoutKop: 50000, paid: true, cancelled: false };
      runInTransaction(t.db, (uow) => pay().createPayout(uow, fact));
      pay().markGiven(fact);

      write().updateOrder("imp", { customerName: "Ольга", saleAmount: "1000", taxExempt: false, sourceId: "olx" });

      expect(row("imp")).toMatchObject({ net_profit_kop: 75000, payout_kop: 50000, tax_coeff_hundredths: 91, customer_name: "Ольга", source_id: "olx" });
      expect(payoutRow("imp")).toEqual({ due: 50000, given: 50000, isGiven: 1 });
      expect(pay().getPayouts([fact]).balance.balanceKop).toBe(0);
    });

    it.each([
      ["sale amount", { saleAmount: "1500" }],
      ["tax-exempt flag", { taxExempt: true }],
    ])("review G2: refuses to change the %s of an imported order", (_name, patch) => {
      seedOrderRow(t.db, { id: "imp", number: 5, sourceId: "prom", origin: "imported", saleKop: 100000, netKop: 75000, payoutKop: 50000 });
      expect(errorOf(() => write().updateOrder("imp", patch)).code).toBe("order.imported_locked");
      expect(row("imp")).toMatchObject({ sale_amount_kop: 100000, net_profit_kop: 75000, payout_kop: 50000 });
    });

    it("blocks a print weight change on an imported order too", () => {
      seedOrderRow(t.db, { id: "imp", number: 5, sourceId: "prom", origin: "imported" });
      expect(errorOf(() => write().updateOrder("imp", { printWeight: "50" })).code).toBe("order.imported_locked");
    });

    it("review R2: the edit preview of an imported order shows the stored profit and payout, not a recalculation", () => {
      seedOrderRow(t.db, { id: "imp", number: 5, sourceId: "prom", origin: "imported", saleKop: 100000, netKop: 80000, payoutKop: 70000 });
      // recalculated it would be 1 000 × 0,93 = 930 and 830 (AC-40, AC-51, ADR-0005)
      expect(write().previewFieldsEdit("imp", { saleAmount: "1000", taxExempt: false })).toMatchObject({
        netProfitKop: 80000,
        payoutKop: 70000,
        payoutBelowThreshold: false,
      });
    });

    it("review R2: the preview of an imported order refuses a changed amount or tax flag, as saving does", () => {
      seedOrderRow(t.db, { id: "imp", number: 5, sourceId: "prom", origin: "imported", saleKop: 100000, netKop: 80000, payoutKop: 70000 });
      expect(errorOf(() => write().previewFieldsEdit("imp", { saleAmount: "1200", taxExempt: false })).code).toBe("order.imported_locked");
      expect(errorOf(() => write().previewFieldsEdit("imp", { saleAmount: "1000", taxExempt: true })).code).toBe("order.imported_locked");
    });

    it("review R2: a zero stored payout of an imported order carries no «below 100 UAH» warning", () => {
      seedOrderRow(t.db, { id: "imp", number: 5, sourceId: "prom", origin: "imported", saleKop: 100000, netKop: 930, payoutKop: 0 });
      expect(write().previewFieldsEdit("imp", { saleAmount: "1000", taxExempt: false })).toMatchObject({ netProfitKop: 930, payoutKop: 0, payoutBelowThreshold: false });
    });
  });

  describe("guards", () => {
    it("refuses to edit a cancelled order", () => {
      seedOrderRow(t.db, { id: "c1", number: 3, sourceId: "prom", cancelled: true });
      expect(errorOf(() => write().updateOrder("c1", { trackingNumber: "x" })).code).toBe("order.cancelled");
    });

    it("reports an unknown order", () => {
      expect(errorOf(() => write().updateOrder("nope", { trackingNumber: "x" })).code).toBe("order.not_found");
    });

    it("returns the updated order card", () => {
      batch("fan", 1, 100);
      const { orderId } = create();
      const card = write().updateOrder(orderId, { customerName: "Іван" });
      expect(card).toMatchObject({ id: orderId, customerName: "Іван" });
    });

    it("an empty patch changes nothing", () => {
      batch("fan", 1, 100);
      const { orderId } = create();
      const before = row(orderId);
      write().updateOrder(orderId, {});
      expect(row(orderId)).toEqual(before);
    });

    it("clears the customer and tracking number when emptied", () => {
      batch("fan", 1, 100);
      const { orderId } = create({ customerName: "Іван", trackingNumber: "T" });
      write().updateOrder(orderId, { customerName: " ", trackingNumber: "" });
      expect(row(orderId)).toMatchObject({ customer_name: null, tracking_number: null });
    });
  });
});
