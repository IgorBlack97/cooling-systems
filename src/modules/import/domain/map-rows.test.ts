import { describe, expect, it } from "vitest";
import { type BatchSourceRow, type ColorRules, mapRows, type OrderSourceRow } from "./map-rows";

const order = (over: Partial<OrderSourceRow> = {}): OrderSourceRow => ({
  kind: "order",
  rowNo: 10,
  orderNumber: 7,
  title: "Білий комплект",
  sourceName: "ОЛХ",
  customerName: null,
  trackingNumber: null,
  saleKop: 170000,
  costKop: 80000,
  taxCoeffHundredths: 93,
  netProfitKop: 78100,
  payoutKop: 68100,
  color: "FF00FF00",
  ...over,
});

const batch = (over: Partial<BatchSourceRow> = {}): BatchSourceRow => ({
  kind: "batch",
  rowNo: 20,
  category: "cooler",
  name: "Кулер",
  store: "Prom",
  purchaseDate: "2026-03-01",
  quantity: 10,
  remaining: 4,
  unitPriceKop: 8500,
  color: "FFFFFF00",
  ...over,
});

const rules: ColorRules = {
  FF00FF00: { payment: "paid", delivery: "received", payoutGiven: true },
  FFFFFF00: { payment: "unpaid", delivery: "shipped", payoutGiven: false },
};

describe("mapRows — orders", () => {
  it("AC-40: keeps the stored coefficient, cost, profit and payout without recalculating", () => {
    const row = order({ taxCoeffHundredths: 91, costKop: 123456, netProfitKop: 5, payoutKop: 0 });
    const { orders } = mapRows([row], { colorRules: rules });
    expect(orders[0]).toMatchObject({ taxCoeffHundredths: 91, costKop: 123456, netProfitKop: 5, payoutKop: 0, saleKop: 170000 });
  });

  it("keeps the order numbers of the sheet", () => {
    const { orders } = mapRows([order({ rowNo: 1, orderNumber: 107 }), order({ rowNo: 2, orderNumber: 3 })], { colorRules: rules });
    expect(orders.map((o) => o.orderNumber)).toEqual([107, 3]);
  });

  it("maps the colour to statuses and the payout to due/given", () => {
    const m = mapRows([order({ color: "FF00FF00" }), order({ rowNo: 11, orderNumber: 8, color: "FFFFFF00" })], { colorRules: rules });
    expect(m.orders.map((o) => [o.paymentStatus, o.deliveryStatus])).toEqual([["paid", "received"], ["unpaid", "shipped"]]);
    expect(m.payouts).toEqual([
      { orderNumber: 7, dueKop: 68100, givenKop: 68100, isGiven: true },
      { orderNumber: 8, dueKop: 0, givenKop: 0, isGiven: false },
    ]);
  });

  it("paid but not given: due is the stored payout, nothing given", () => {
    const m = mapRows([order({ color: "PAIDNOTGIVEN" })], { colorRules: { PAIDNOTGIVEN: { payment: "paid", delivery: "shipped", payoutGiven: false } } });
    expect(m.payouts[0]).toEqual({ orderNumber: 7, dueKop: 68100, givenKop: 0, isGiven: false });
  });

  describe("AC-41 unclear rows are never guessed or dropped", () => {
    it("a colour without a rule goes to pending", () => {
      const m = mapRows([order({ color: "FF123456" })], { colorRules: rules });
      expect(m.orders).toEqual([]);
      expect(m.pending).toEqual([expect.objectContaining({ rowNo: 10, reason: "unknown_color" })]);
    });

    it("with no rules at all every coloured order waits for the owner", () => {
      const m = mapRows([order(), order({ rowNo: 11, orderNumber: 8, color: "FFFFFF00" })]);
      expect(m.orders).toEqual([]);
      expect(m.pending.map((p) => p.rowNo)).toEqual([10, 11]);
    });

    it("a row without a colour waits too, unless a rule for 'no colour' exists", () => {
      expect(mapRows([order({ color: null })], { colorRules: rules }).pending[0]).toMatchObject({ reason: "unknown_color" });
      const m = mapRows([order({ color: null })], { colorRules: { ...rules, none: { payment: "unpaid", delivery: "not_shipped", payoutGiven: false } } });
      expect(m.pending).toEqual([]);
      expect(m.orders).toHaveLength(1);
    });

    it("a decision of the owner resolves exactly that row and keeps its number", () => {
      const m = mapRows([order({ color: "FF123456", orderNumber: 55 })], {
        colorRules: rules,
        decisions: { 10: { payment: "paid", delivery: "shipped", payoutGiven: false } },
      });
      expect(m.pending).toEqual([]);
      expect(m.orders[0]).toMatchObject({ orderNumber: 55, paymentStatus: "paid", deliveryStatus: "shipped" });
    });

    it("a pending row still carries its sheet row and order number for the report", () => {
      const m = mapRows([order({ color: "FF123456", orderNumber: 55 })], { colorRules: rules });
      expect(m.pending[0]).toMatchObject({ rowNo: 10, orderNumber: 55, color: "FF123456" });
    });

    it("rows that are fine are still mapped next to pending ones", () => {
      const m = mapRows([order(), order({ rowNo: 11, orderNumber: 8, color: "FF123456" })], { colorRules: rules });
      expect(m.orders.map((o) => o.orderNumber)).toEqual([7]);
      expect(m.pending.map((p) => p.orderNumber)).toEqual([8]);
    });

    it("an invalid number is pending, not a crash or a silent zero", () => {
      const m = mapRows([order({ saleKop: -5 }), order({ rowNo: 11, orderNumber: 0 }), order({ rowNo: 12, orderNumber: 9, taxCoeffHundredths: 0 })], { colorRules: rules });
      expect(m.orders).toEqual([]);
      expect(m.pending.map((p) => p.reason)).toEqual(["invalid_value", "invalid_value", "invalid_value"]);
    });

    it("an empty order source is pending", () => {
    expect(mapRows([order({ sourceName: " " })], { colorRules: rules }).pending[0]).toMatchObject({ reason: "invalid_value" });
  });

  it("a duplicate order number is pending for the second row", () => {
      const m = mapRows([order(), order({ rowNo: 11 })], { colorRules: rules });
      expect(m.orders).toHaveLength(1);
      expect(m.pending).toEqual([expect.objectContaining({ rowNo: 11, reason: "duplicate_number" })]);
    });
  });
});

describe("mapRows — batches", () => {
  it("transfers quantity, remainder and price as written; consumed = initial − remaining", () => {
    const { batches } = mapRows([batch()], { colorRules: rules });
    expect(batches[0]).toMatchObject({ category: "cooler", initialQuantity: 10, remaining: 4, consumedBeforeImport: 6, unitPriceKop: 8500, store: "Prom" });
  });

  it("without an initial quantity it equals the remainder, and the report is told", () => {
    const m = mapRows([batch({ quantity: null, remaining: 3 })]);
    expect(m.batches[0]).toMatchObject({ initialQuantity: 3, remaining: 3, consumedBeforeImport: 0, initialQuantityAssumed: true });
  });

  it("green means used up, yellow means something is left", () => {
    const m = mapRows([batch({ color: "FF00FF00", remaining: 0 }), batch({ rowNo: 21, color: "FFFFFF00", remaining: 2 })]);
    expect(m.pending).toEqual([]);
    expect(m.batches.map((b) => b.remaining)).toEqual([0, 2]);
  });

  it("a colour that contradicts the number goes to pending", () => {
    const m = mapRows([batch({ color: "FF00FF00", remaining: 2 }), batch({ rowNo: 21, color: "FFFFFF00", remaining: 0 })]);
    expect(m.batches).toEqual([]);
    expect(m.pending.map((p) => p.reason)).toEqual(["ambiguous_state", "ambiguous_state"]);
  });

  it("an unknown colour on a batch goes to pending", () => {
    expect(mapRows([batch({ color: "FF123456" })]).pending[0]).toMatchObject({ reason: "unknown_color" });
  });

  it("no colour is fine: the numbers decide", () => {
    expect(mapRows([batch({ color: null })]).batches).toHaveLength(1);
  });

  it("a remainder above the initial quantity is invalid", () => {
    expect(mapRows([batch({ quantity: 2, remaining: 5, color: null })]).pending[0]).toMatchObject({ reason: "invalid_value" });
  });

  it("batches without a date keep the order of the rows, oldest first", () => {
    const m = mapRows([batch({ rowNo: 30, purchaseDate: null, color: null }), batch({ rowNo: 31, purchaseDate: null, color: null }), batch({ rowNo: 32, purchaseDate: "2026-01-01", color: null })]);
    expect(m.batches.map((b) => [b.rowNo, b.position, b.purchaseDate])).toEqual([[30, 0, null], [31, 1, null], [32, 2, "2026-01-01"]]);
  });
});

describe("review G5: decisions and rows that cannot be read", () => {
  it("a row without a source waits, and the owner can fill the value in with his decision (AC-41)", () => {
    const row = order({ sourceName: "" });
    expect(mapRows([row], { colorRules: rules }).pending).toEqual([expect.objectContaining({ rowNo: 10, reason: "invalid_value" })]);
    const decided = mapRows([row], { decisions: { 10: { payment: "paid", delivery: "received", payoutGiven: false, values: { sourceName: "ОЛХ" } } } });
    expect(decided.pending).toEqual([]);
    expect(decided.orders[0]).toMatchObject({ orderNumber: 7, sourceName: "ОЛХ" });
  });

  it("a skip decision drops the row on purpose and reports it, nothing is lost silently", () => {
    const row = order({ saleKop: Number.NaN });
    const m = mapRows([row, order({ rowNo: 11, orderNumber: 8 })], { colorRules: rules, decisions: { 10: { skip: true } } });
    expect(m.orders.map((o) => o.orderNumber)).toEqual([8]);
    expect(m.pending).toEqual([]);
    expect(m.skipped).toEqual([{ rowNo: 10, kind: "order", orderNumber: 7, costKop: 80000 }]); // an amount that cannot be read is simply not named
  });

  it("a batch row with an unknown colour is resolved by a decision keyed with its row and block", () => {
    const row = batch({ rowNo: 20, category: "psu", color: "FFFF0000" });
    expect(mapRows([row]).pending).toEqual([expect.objectContaining({ rowNo: 20, reason: "unknown_color" })]);
    expect(mapRows([row], { batchDecisions: { "20:psu": { accept: true } } })).toMatchObject({ pending: [], batches: [{ name: "Кулер", remaining: 4 }] });
    // the same row number in another block is a different batch and is not affected
    expect(mapRows([row], { batchDecisions: { "20:cooler": { accept: true } } }).pending).toHaveLength(1);
    expect(mapRows([row], { batchDecisions: { "20:psu": { skip: true } } })).toMatchObject({ batches: [], pending: [], skipped: [{ rowNo: 20, kind: "batch" }] });
  });

  it("a filled batch row without a name is pending, not skipped", () => {
    const m = mapRows([batch({ name: "", rowNo: 36 })]);
    expect(m.batches).toEqual([]);
    expect(m.pending).toEqual([expect.objectContaining({ rowNo: 36, reason: "invalid_value", detail: expect.stringContaining("name") })]);
  });
});

describe("mapRows — review R4", () => {
  const price = (o: { saleKop: number; costKop: number; taxCoeffHundredths: number }) => ({
    netProfitKop: Math.round((o.saleKop * o.taxCoeffHundredths) / 100) - o.costKop,
    payoutKop: 12300,
  });

  describe("net profit and payout the sheet does not hold are priced by the injected rule", () => {
    it("takes both from the rule when the row has none", () => {
      const row = order({ taxCoeffHundredths: 91, netProfitKop: null, payoutKop: null });
      expect(mapRows([row], { colorRules: rules, priceOrder: price }).orders[0]).toMatchObject({ netProfitKop: 74700, payoutKop: 12300 });
    });

    it("keeps a payout the sheet does hold and prices only the profit", () => {
      const row = order({ netProfitKop: null, payoutKop: 5000 });
      expect(mapRows([row], { colorRules: rules, priceOrder: price }).orders[0]).toMatchObject({ netProfitKop: 78100, payoutKop: 5000 });
    });

    it("uses the amounts the owner supplies in a decision, then prices the rest", () => {
      const row = order({ saleKop: Number.NaN, netProfitKop: null, payoutKop: null });
      const decisions = { 10: { payment: "paid" as const, delivery: "received" as const, payoutGiven: false, values: { saleKop: 200000 } } };
      expect(mapRows([row], { decisions, priceOrder: price }).orders[0]).toMatchObject({ saleKop: 200000, netProfitKop: 106000 });
    });

    it("an owner's net profit wins over the priced one", () => {
      const row = order({ netProfitKop: null, payoutKop: null });
      const decisions = { 10: { payment: "paid" as const, delivery: "received" as const, payoutGiven: false, values: { netProfitKop: 5 } } };
      expect(mapRows([row], { decisions, priceOrder: price }).orders[0]).toMatchObject({ netProfitKop: 5, payoutKop: 12300 });
    });

    it("waits as invalid_value when nothing can price the row", () => {
      const row = order({ netProfitKop: null, payoutKop: null });
      expect(mapRows([row], { colorRules: rules }).pending).toEqual([expect.objectContaining({ reason: "invalid_value" })]);
    });
  });

  describe("a decision without a state never invents one (AC-41)", () => {
    it("values alone fall back to the colour rule", () => {
      const row = order({ sourceName: "" });
      const m = mapRows([row], { colorRules: rules, decisions: { 10: { values: { sourceName: "OLX" } } } });
      expect(m.pending).toEqual([]);
      expect(m.orders[0]).toMatchObject({ sourceName: "OLX", paymentStatus: "paid", deliveryStatus: "received" });
      expect(m.payouts[0]).toMatchObject({ isGiven: true, givenKop: 68100 });
    });

    it("values alone on a row whose colour has no rule keep it pending, not unpaid with a debt", () => {
      const row = order({ sourceName: "", color: "FF123456" });
      const m = mapRows([row], { colorRules: rules, decisions: { 10: { values: { sourceName: "OLX" } } } });
      expect(m.orders).toEqual([]);
      expect(m.payouts).toEqual([]);
      expect(m.pending).toEqual([expect.objectContaining({ reason: "unknown_color" })]);
    });
  });

  describe("skipped and pending rows are named", () => {
    it("a skipped order names its number and amounts, so the totals can be adjusted", () => {
      const m = mapRows([order()], { decisions: { 10: { skip: true } } });
      expect(m.skipped).toEqual([{ rowNo: 10, kind: "order", orderNumber: 7, saleKop: 170000, costKop: 80000 }]);
    });

    it("a skipped batch names its block", () => {
      const m = mapRows([batch({ rowNo: 36, category: "psu" })], { batchDecisions: { "36:psu": { skip: true } } });
      expect(m.skipped).toEqual([{ rowNo: 36, kind: "batch", block: "psu" }]);
    });

    it("a pending batch row names its block", () => {
      const m = mapRows([batch({ rowNo: 36, category: "extra", name: "" })]);
      expect(m.pending).toEqual([expect.objectContaining({ rowNo: 36, block: "extra", reason: "invalid_value" })]);
    });
  });

  describe("a batch row can be completed, not only skipped", () => {
    it("a nameless row is transferred once the owner names it", () => {
      const row = batch({ rowNo: 36, name: "" });
      const m = mapRows([row], { batchDecisions: { "36:cooler": { values: { name: "Кулер без назви" } } } });
      expect(m.pending).toEqual([]);
      expect(m.batches[0]).toMatchObject({ name: "Кулер без назви", unitPriceKop: 8500 });
    });

    it("an empty price is completed by the owner too", () => {
      const row = batch({ unitPriceKop: Number.NaN });
      const m = mapRows([row], { batchDecisions: { "20:cooler": { values: { unitPriceKop: 9000 } } } });
      expect(m.batches[0]).toMatchObject({ unitPriceKop: 9000 });
    });
  });
});
