import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runImport, type ImportConfig } from "../src/modules/import/app/run-import";
import { hundredths, integer, kopecks } from "../src/modules/import/infra/extract-rows";
import { readWorkbook } from "../src/modules/import/infra/xlsx-reader";
import { createCatalogService, createInventoryService } from "../src/modules/inventory/app";
import { createOrdersReadService } from "../src/modules/orders/app/read";
import { createOrdersWriteService } from "../src/modules/orders/app/write";
import { createPayoutsService } from "../src/modules/payouts/app";
import { AppError } from "../src/shared/errors";
import { assertBatchInvariant } from "./helpers/inventory-fixtures";
import { makeXlsx, type TestCell } from "./helpers/make-xlsx";
import { makeTestDb, type TestDb } from "./helpers/test-db";

const GREEN = "FF00FF00";
const YELLOW = "FFFFFF00";
const RED = "FFFF0000";

describe("one-time import from Excel", () => {
  let t: TestDb;
  let dir: string;
  const clock = () => new Date("2026-12-24T12:00:00.000Z");

  beforeEach(() => {
    t = makeTestDb();
    dir = mkdtempSync(join(tmpdir(), "import-test-"));
  });
  afterEach(() => {
    t.cleanup();
    rmSync(dir, { recursive: true, force: true });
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

  /** Order rows start at 7, as in the real workbook; component blocks share the same rows. */
  function sheetCells(extra: Record<string, TestCell> = {}): Record<string, TestCell> {
    return {
      D7: { v: "Кулер A", fill: GREEN },
      E7: "Prom",
      F7: 10,
      G7: 85,
      I7: 0,
      D8: { v: "Кулер A", fill: YELLOW },
      E8: "Prom",
      F8: 10,
      G8: 95.5,
      I8: 4,
      P7: "Контролер",
      Q7: "Aliexpress",
      S7: 200,
      U7: 3,
      AY7: { v: 101, fill: GREEN },
      AZ7: "Комплект 1",
      BA7: "ОЛХ",
      BH7: 800,
      BI7: 1700,
      BJ7: 781,
      BL7: "Тест Клієнт",
      BO7: "TTN-1",
      AY8: { v: 102, fill: YELLOW },
      AZ8: "Комплект 2",
      BA8: "Prom",
      BH8: 1234.56,
      BI8: 2000.1,
      BJ8: 700,
      ...extra,
    };
  }
  const file = (cells: Record<string, TestCell> = sheetCells(), name = "test.xlsx", deflate = true) => {
    const path = join(dir, name);
    writeFileSync(path, makeXlsx([{ name: "Замовлення", cells }, { name: "Аналіз", cells: { D3: "61 комплект" } }], { deflate }));
    return path;
  };
  const rules: ImportConfig["colorRules"] = {
    [GREEN]: { payment: "paid", delivery: "received", payoutGiven: true },
    [YELLOW]: { payment: "unpaid", delivery: "shipped", payoutGiven: false },
  };
  const base: ImportConfig = { colorRules: rules };
  const run = (path: string, config: ImportConfig, write = false) => runImport({ db: t.db, file: path, write, config, now: clock });
  const count = (table: string) => (t.db.$client.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
  const expected = { ordersCount: 2, saleTotalKop: 170000 + 200010, costTotalKop: 80000 + 123456, owedToFatherKop: 0 };

  describe("reading the workbook", () => {
    it("reads sheets, shared strings, numbers and fill colours, with deflate or stored entries", () => {
      for (const deflate of [true, false]) {
        const wb = readWorkbook(file(sheetCells(), `r${deflate}.xlsx`, deflate));
        expect(wb.sheetNames).toEqual(["Замовлення", "Аналіз"]);
        const s = wb.sheet("Замовлення")!;
        expect(s.cell("AZ", 7)).toMatchObject({ value: "Комплект 1", fill: null });
        expect(s.cell("AY", 7)).toMatchObject({ value: "101", fill: GREEN });
        expect(s.cell("G", 8)?.value).toBe("95.5");
        expect(s.cell("ZZ", 99)).toBeUndefined();
        expect(wb.sheet("Немає")).toBeUndefined();
      }
    });

    it("refuses a file that is not an xlsx", () => {
      const path = join(dir, "bad.xlsx");
      writeFileSync(path, "not a zip");
      expect(errorOf(() => readWorkbook(path)).code).toBe("import.bad_file");
    });
  });

  describe("number cells as Excel writes them", () => {
    it("reads whole numbers written as 3.0 and refuses real fractions", () => {
      expect([integer("3.0"), integer("3"), integer("-2.00"), integer("")]).toEqual([3, 3, -2, Number.NaN]);
      expect(integer("2.5")).toBeNaN();
      expect(integer("abc")).toBeNaN();
    });

    it("reads money to kopecks with half-up rounding and no float noise", () => {
      expect([kopecks("180.0"), kopecks("95.5"), kopecks("751.649"), kopecks("2.9999999999999996"), kopecks("0.6")]).toEqual([18000, 9550, 75165, 300, 60]);
      expect(kopecks("1e3")).toBeNaN();
      expect(kopecks("")).toBeNaN();
    });

    it("review G5: reads a tax coefficient written as 0.91, 0,91, 91 or 1", () => {
      expect([hundredths("0.91"), hundredths("0,93"), hundredths("91"), hundredths("93.0"), hundredths("1"), hundredths("1.0")]).toEqual([91, 93, 91, 93, 100, 100]);
      expect(hundredths("")).toBeNaN();
      expect(hundredths("abc")).toBeNaN();
      expect(hundredths("0.915")).toBeNaN();
    });

    it("review R4: absorbs binary noise of a coefficient but still refuses a real third decimal", () => {
      expect([hundredths("0.93000000000000005"), hundredths("0.9299999999999999"), hundredths("0.91000000000000003"), hundredths("93.00000000000001"), hundredths("92.99999999999999")]).toEqual([93, 93, 91, 93, 93]);
      expect([hundredths("0.9251"), hundredths("0.925"), hundredths("93.5")].every(Number.isNaN)).toBe(true);
    });

    it("transfers a sheet whose whole numbers are stored as 3.0", () => {
      const cells = sheetCells({ F8: { v: null }, AY7: { v: "101.0" as unknown as number, fill: GREEN } });
      expect(run(file(cells), base).report.pending).toEqual([]);
    });
  });

  describe("AC-39 dry run", () => {
    it("prints a report and writes nothing", () => {
      const result = run(file(), base);
      expect(result.written).toBe(false);
      expect(result.report).toMatchObject({ ordersCount: 2, saleTotalKop: 370010, costTotalKop: 203456, batchesCount: 3, pending: [] });
      expect(count("orders")).toBe(0);
      expect(count("batches")).toBe(0);
      expect(count("components")).toBe(0);
    });

    it("shows both values when the report differs from the totals of the sheet", () => {
      const result = run(file(), { ...base, expect: { ...expected, saleTotalKop: 1 } });
      expect(result.reconciliation).toEqual({ matches: false, differences: [{ field: "saleTotalKop", reported: 370010, expected: 1 }] });
    });
  });

  describe("AC-39 / AC-40 write", () => {
    it("transfers batches, orders and payouts as written, keeping numbers and not recalculating", () => {
      const result = run(file(), { ...base, expect: expected }, true);
      expect(result).toMatchObject({ written: true, reconciliation: { matches: true } });

      const orders = createOrdersReadService({ db: t.db });
      const first = orders.listOrders({}).find((o) => o.orderNumber === 101)!;
      const row = t.db.$client.prepare("SELECT * FROM orders WHERE order_number = 101").get() as Record<string, number | string | null>;
      expect(first).toBeTruthy();
      expect(row).toMatchObject({
        origin: "imported",
        sale_amount_kop: 170000,
        cost_kop: 80000,
        net_profit_kop: 78100,
        tax_coeff_hundredths: 93,
        payment_status: "paid",
        delivery_status: "received",
        customer_name: "Тест Клієнт",
        tracking_number: "TTN-1",
      });
      const second = t.db.$client.prepare("SELECT cost_kop, sale_amount_kop, payment_status, delivery_status FROM orders WHERE order_number = 102").get();
      expect(second).toEqual({ cost_kop: 123456, sale_amount_kop: 200010, payment_status: "unpaid", delivery_status: "shipped" });
      expect(count("order_items")).toBe(0);
      expect(count("allocations")).toBe(0);
      expect(count("payouts")).toBe(2);
    });

    it("transfers batches with the written remainders and creates components and stores once", () => {
      run(file(), { ...base, expect: expected }, true);
      const stock = createInventoryService({ db: t.db, now: clock }).getStock();
      const cooler = stock.components.find((c) => c.name === "Кулер A")!;
      expect(cooler.remaining).toBe(4);
      expect(cooler.batches.map((b) => [b.initialQuantity, b.remaining, b.unitPriceKop])).toEqual([[10, 0, 8500], [10, 4, 9550]]);
      expect(stock.components.find((c) => c.name === "Контролер")?.remaining).toBe(3);
      expect(count("components")).toBe(2);
      expect(count("stores")).toBe(2);
      assertBatchInvariant(t.db);
    });

    it("an initial quantity missing in the sheet equals the remainder", () => {
      run(file(), { ...base, expect: expected }, true);
      const batch = t.db.$client.prepare("SELECT initial_quantity AS q, consumed_before_import AS c FROM batches WHERE unit_price_kop = 20000").get();
      expect(batch).toEqual({ q: 3, c: 0 });
    });

    it("keeps the stored payout state: given payout is given, unpaid has nothing due", () => {
      const cells = sheetCells({ BK7: 681, BK8: 500 });
      run(file(cells), { ...base, layout: { payoutColumn: "BK" }, expect: { ...expected, owedToFatherKop: 0 } }, true);
      const payout = (n: number) =>
        t.db.$client.prepare("SELECT p.due_kop AS due, p.given_kop AS given, p.is_given AS isGiven FROM payouts p JOIN orders o ON o.id = p.order_id WHERE o.order_number = ?").get(n);
      expect(payout(101)).toEqual({ due: 68100, given: 68100, isGiven: 1 });
      expect(payout(102)).toEqual({ due: 0, given: 0, isGiven: 0 });
    });

    it("AC-40: a stored coefficient of 0,91 and a hand-written cost are kept, and the profit follows them", () => {
      const cells = sheetCells({ BK7: 91, BK8: 93 });
      run(file(cells), { ...base, layout: { taxCoeffColumn: "BK" }, expect: expected }, true);
      const card = createOrdersReadService({ db: t.db }).getOrder(
        (t.db.$client.prepare("SELECT id FROM orders WHERE order_number = 101").get() as { id: string }).id,
      );
      expect(card).toMatchObject({ taxCoeffHundredths: 91, costKop: 80000, netProfitKop: 74700, origin: "imported" }); // 1 700 × 0,91 − 800: the owner chose the formula (review R4)
    });

    it("new orders are created after the import with the next number (AC-65)", () => {
      run(file(), { ...base, expect: expected }, true);
      createCatalogService({ db: t.db, now: clock });
      createInventoryService({ db: t.db, now: clock }).addBatch({
        componentId: (t.db.$client.prepare("SELECT id FROM components WHERE name = 'Кулер A'").get() as { id: string }).id,
        storeId: (t.db.$client.prepare("SELECT id FROM stores LIMIT 1").get() as { id: string }).id,
        purchaseDate: "2026-12-20",
        quantity: 5,
        unitPriceKop: 100,
      });
      const sourceId = (t.db.$client.prepare("SELECT id FROM order_sources LIMIT 1").get() as { id: string }).id;
      const componentId = (t.db.$client.prepare("SELECT id FROM components WHERE name = 'Кулер A'").get() as { id: string }).id;
      const { orderNumber } = createOrdersWriteService({ db: t.db, now: clock }).createOrder({
        sourceId,
        items: [{ componentId, quantity: 1 }],
        printWeight: "0",
        saleAmount: "10",
      });
      expect(orderNumber).toBe(103);
    });

    it("an imported order cannot be cancelled and its statuses can change (AC-52)", async () => {
      run(file(), { ...base, expect: expected }, true);
      const id = (t.db.$client.prepare("SELECT id FROM orders WHERE order_number = 102").get() as { id: string }).id;
      const { createCancelOrderService } = await import("../src/modules/orders/app/cancel-order");
      const { createOrderStatusService } = await import("../src/modules/orders/app/change-status");
      expect(errorOf(() => createCancelOrderService({ db: t.db, now: clock }).cancelOrder(id)).code).toBe("order.imported_locked");
      createOrderStatusService({ db: t.db, now: clock }).setPayment(id, true);
      expect(createPayoutsService({ db: t.db, now: clock })).toBeTruthy();
      expect(t.db.$client.prepare("SELECT payment_status FROM orders WHERE id = ?").get(id)).toEqual({ payment_status: "paid" });
    });
  });

  describe("review G5: what the real sheet needs", () => {
    it("warns when no tax coefficient column is named, because every order then gets 0,93", () => {
      expect(run(file(), base).warnings.join("\n")).toContain("коефіцієнта");
      expect(run(file(), { ...base, layout: { taxCoeffColumn: "BK" } }).warnings.join("\n")).not.toContain("коефіцієнта");
    });

    it("reads a coefficient written as 0.91 and keeps it as transferred", () => {
      const cells = sheetCells({ BK7: "0.91" as unknown as number, BK8: 93 });
      run(file(cells), { ...base, layout: { taxCoeffColumn: "BK" }, expect: expected }, true);
      expect(t.db.$client.prepare("SELECT tax_coeff_hundredths AS c FROM orders WHERE order_number = 101").get()).toEqual({ c: 91 });
    });

    it("a filled batch row without a name waits for the owner instead of vanishing", () => {
      const cells = sheetCells({ F20: 5, I20: 5, G20: 10 });
      const result = run(file(cells), base);
      expect(result.report.pending).toEqual([expect.objectContaining({ rowNo: 20, reason: "invalid_value" })]);
      const decided = run(file(cells), { ...base, batchDecisions: { "20:cooler": { skip: true } } });
      expect(decided.report.pending).toEqual([]);
      expect(decided.report.skippedCount).toBe(1);
    });

    it("an order row without a number and a title but with other values waits too, and a decision can skip it", () => {
      const cells = sheetCells({ BA9: "ОЛХ", BI9: 100 });
      expect(run(file(cells), base).report.pending).toEqual([expect.objectContaining({ rowNo: 9, reason: "invalid_value" })]);
      expect(run(file(cells), { ...base, decisions: { 9: { skip: true } } }).report.pending).toEqual([]);
    });

    it("an order row without a source is transferred once the owner names the source", () => {
      const cells = sheetCells({ AY9: { v: 103, fill: GREEN }, AZ9: "Без джерела", BH9: 10, BI9: 20, BJ9: 10 });
      expect(run(file(cells), base).report.pending).toEqual([expect.objectContaining({ rowNo: 9, reason: "invalid_value" })]);
      const decisions = { 9: { payment: "paid" as const, delivery: "received" as const, payoutGiven: true, values: { sourceName: "Prom" } } };
      expect(run(file(cells), { ...base, decisions }).report.pending).toEqual([]);
    });

    it("keeps the name of the order and shows it on the card", () => {
      run(file(), { ...base, expect: expected }, true);
      expect(t.db.$client.prepare("SELECT title FROM orders WHERE order_number = 101").get()).toEqual({ title: "Комплект 1" });
      const id = (t.db.$client.prepare("SELECT id FROM orders WHERE order_number = 101").get() as { id: string }).id;
      expect(createOrdersReadService({ db: t.db }).getOrder(id).title).toBe("Комплект 1");
    });
  });

  describe("AC-41 rows that cannot be matched", () => {
    const unclear = () => sheetCells({ AY9: { v: 103, fill: RED }, AZ9: "Незрозумілий", BA9: "ОЛХ", BH9: 10, BI9: 20, BJ9: 10 });

    it("lists the row in the report instead of guessing or dropping it", () => {
      const result = run(file(unclear()), base);
      expect(result.report.ordersCount).toBe(2);
      expect(result.report.pending).toEqual([expect.objectContaining({ rowNo: 9, orderNumber: 103, color: RED, reason: "unknown_color" })]);
    });

    it("refuses to write while a row is unresolved and writes nothing", () => {
      const err = errorOf(() => run(file(unclear()), { ...base, expect: expected }, true));
      expect(err.code).toBe("import.unresolved_rows");
      expect(count("orders")).toBe(0);
      expect(count("components")).toBe(0);
    });

    it("after the owner's decision all rows go in one run with their numbers", () => {
      const decisions = { 9: { payment: "paid" as const, delivery: "shipped" as const, payoutGiven: false } };
      run(file(unclear()), { ...base, decisions, expect: { ...expected, ordersCount: 3, saleTotalKop: expected.saleTotalKop + 2000, costTotalKop: expected.costTotalKop + 1000 } }, true);
      expect(t.db.$client.prepare("SELECT order_number FROM orders ORDER BY order_number").all()).toEqual([{ order_number: 101 }, { order_number: 102 }, { order_number: 103 }]);
    });
  });

  describe("review R4: profit by the formula, payouts, decisions and what the report names", () => {
    const payoutOf = (n: number) =>
      t.db.$client.prepare("SELECT p.due_kop AS due, p.given_kop AS given FROM payouts p JOIN orders o ON o.id = p.order_id WHERE o.order_number = ?").get(n);

    it("does not read the BJ column: the profit is sale × coefficient − cost, whatever BJ says", () => {
      const cells = sheetCells({ BJ7: 999999, BJ8: 1 });
      run(file(cells), { ...base, expect: expected }, true);
      const net = (n: number) => (t.db.$client.prepare("SELECT net_profit_kop AS v FROM orders WHERE order_number = ?").get(n) as { v: number }).v;
      expect(net(101)).toBe(78100); // 1 700 × 0,93 − 800
      expect(net(102)).toBe(62553); // 2 000,10 × 0,93 = 1 860,09 (half up) − 1 234,56
    });

    it("without a payout column the payout is derived from the profit (profit − 100 UAH), and a given row is given", () => {
      run(file(), { ...base, expect: { ...expected, owedToFatherKop: 0 } }, true);
      expect(payoutOf(101)).toEqual({ due: 68100, given: 68100 });
      expect(payoutOf(102)).toEqual({ due: 0, given: 0 });
    });

    it("with a payout column the stored payout is kept as written", () => {
      run(file(sheetCells({ BK7: 500, BK8: 300 })), { ...base, layout: { payoutColumn: "BK" }, expect: expected }, true);
      expect(payoutOf(101)).toEqual({ due: 50000, given: 50000 });
    });

    it("says that the payouts were derived, not read", () => {
      expect(run(file(), base).warnings.join("\n")).toContain("розраховано");
    });

    it("a decision with only a source on a row without a state does not write it as unpaid with a debt", () => {
      const cells = sheetCells({ AY9: { v: 103, fill: RED }, AZ9: "Без джерела", BH9: 10, BI9: 20 });
      const decisions = { 9: { values: { sourceName: "Prom" } } };
      const result = run(file(cells), { ...base, decisions });
      expect(result.report.pending).toEqual([expect.objectContaining({ rowNo: 9, reason: "unknown_color" })]);
    });

    it("refuses a malformed decision by name, before anything is read or written", () => {
      for (const config of [
        { ...base, decisions: { 9: { skip: false } } },
        { ...base, decisions: { 9: { payment: "Paid", delivery: "received", payoutGiven: true } } },
        { ...base, batchDecisions: { "20:cooling": { skip: true } } },
      ]) {
        expect(errorOf(() => run(file(), config as unknown as ImportConfig)).code).toBe("import.invalid_config");
      }
      expect(count("orders")).toBe(0);
    });

    it("the report names a skipped order and a skipped batch, with the block of the batch", () => {
      const cells = sheetCells({ BA9: "ОЛХ", BI9: 100, F20: 5, I20: 5, G20: 10 });
      const result = run(file(cells), { ...base, decisions: { 9: { skip: true } }, batchDecisions: { "20:cooler": { skip: true } } });
      expect(result.report.skipped).toEqual([
        expect.objectContaining({ rowNo: 9, kind: "order" }),
        expect.objectContaining({ rowNo: 20, kind: "batch", block: "cooler" }),
      ]);
    });

    it("a pending batch row names its block", () => {
      const cells = sheetCells({ F20: 5, I20: 5, G20: 10 });
      expect(run(file(cells), base).report.pending).toEqual([expect.objectContaining({ rowNo: 20, block: "cooler" })]);
    });

    it("a nameless batch row is transferred once the owner names it, and the batch count can be checked", () => {
      const cells = sheetCells({ F20: 5, I20: 5, G20: 10 });
      const config: ImportConfig = { ...base, batchDecisions: { "20:cooler": { values: { name: "Кулер C" } } }, expect: { ...expected, batchesCount: 4 } };
      expect(run(file(cells), config).reconciliation).toMatchObject({ matches: true });
      expect(run(file(cells), { ...config, expect: { ...expected, batchesCount: 5 } }).reconciliation).toMatchObject({ matches: false });
    });
  });

  describe("write guards", () => {
    it("refuses a database that already has data and changes nothing", () => {
      run(file(), { ...base, expect: expected }, true);
      const before = count("orders");
      expect(errorOf(() => run(file(), { ...base, expect: expected }, true)).code).toBe("import.not_empty");
      expect(count("orders")).toBe(before);
    });

    it("refuses without the totals of the sheet, or when they differ", () => {
      expect(errorOf(() => run(file(), base, true)).code).toBe("import.totals_required");
      expect(errorOf(() => run(file(), { ...base, expect: { ...expected, ordersCount: 9 } }, true)).code).toBe("import.totals_mismatch");
      expect(count("orders")).toBe(0);
    });

    it("rolls everything back when a step fails halfway", () => {
      t.db.$client.exec("CREATE TRIGGER fail_second BEFORE INSERT ON orders WHEN NEW.order_number = 102 BEGIN SELECT RAISE(ABORT, 'boom'); END;");
      expect(() => run(file(), { ...base, expect: expected }, true)).toThrow();
      for (const table of ["orders", "payouts", "batches", "components", "stores", "order_sources"]) expect(count(table)).toBe(0);
    });
  });
});
