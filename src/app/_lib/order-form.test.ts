import { describe, expect, it } from "vitest";
import { kitFromPreset, type KitRow, type OrderFormState, readPreviewReply, resetPicks, toOrderInput, toOrderPatch } from "./order-form";

const state = (over: Partial<OrderFormState> = {}): OrderFormState => ({
  presetId: "",
  kit: [{ componentId: "fan", quantity: "3", manual: false, picks: {} }],
  printWeight: "120",
  saleAmount: "1700",
  sourceId: "olx",
  customerName: " Test ",
  trackingNumber: "",
  taxExempt: false,
  ...over,
});

describe("kitFromPreset (AC-14)", () => {
  it("fills the kit from the preset with FIFO proposals and the quantity as text", () => {
    expect(kitFromPreset([{ componentId: "fan", quantity: 3 }, { componentId: "psu", quantity: 1 }])).toEqual([
      { componentId: "fan", quantity: "3", manual: false, picks: {} },
      { componentId: "psu", quantity: "1", manual: false, picks: {} },
    ]);
  });
});

describe("toOrderInput", () => {
  it("review G6: a component in manual mode with nothing chosen sends an empty picks list, not FIFO", () => {
    const input = toOrderInput(state({ kit: [{ componentId: "fan", quantity: "3", manual: true, picks: { a: 0 } }] }));
    expect(input.items).toEqual([{ componentId: "fan", quantity: 3, picks: [] }]);
  });

  it("sends the typed text as it is: the server parses money, weight and quantity", () => {
    const input = toOrderInput(state({ saleAmount: "1700,555", printWeight: "12,34" }));
    expect(input.saleAmount).toBe("1700,555");
    expect(input.printWeight).toBe("12,34");
  });

  it("sends picks only for a component in manual mode and only the non-zero ones", () => {
    const input = toOrderInput(
      state({
        kit: [
          { componentId: "fan", quantity: "3", manual: true, picks: { a: 2, b: 0, c: 1 } },
          { componentId: "psu", quantity: "1", manual: false, picks: { x: 1 } },
        ],
      }),
    );
    expect(input.items).toEqual([
      { componentId: "fan", quantity: 3, picks: [{ batchId: "a", quantity: 2 }, { batchId: "c", quantity: 1 }] },
      { componentId: "psu", quantity: 1 },
    ]);
  });

  it("a quantity that is not a whole number becomes 0 so the server refuses it with its own message", () => {
    expect(toOrderInput(state({ kit: [{ componentId: "fan", quantity: "1,5", manual: false, picks: {} }] })).items[0].quantity).toBe(0);
    expect(toOrderInput(state({ kit: [{ componentId: "fan", quantity: "", manual: false, picks: {} }] })).items[0].quantity).toBe(0);
  });

  it("trims the customer, keeps empty tracking as null and passes the tax-exempt flag", () => {
    const input = toOrderInput(state({ taxExempt: true }));
    expect(input.customerName).toBe("Test");
    expect(input.trackingNumber).toBeNull();
    expect(input.taxExempt).toBe(true);
  });

  it("preview mode fills what a half-typed form lacks, so the calculation never waits for the source or the amount", () => {
    const input = toOrderInput(state({ sourceId: "", saleAmount: "", printWeight: " " }), { forPreview: true });
    expect(input.sourceId).toBe("preview");
    expect(input.saleAmount).toBe("0");
    expect(input.printWeight).toBe("0");
  });

  it("save mode never invents values: an empty source stays empty (AC-09)", () => {
    const input = toOrderInput(state({ sourceId: "", saleAmount: "" }));
    expect(input.sourceId).toBe("");
    expect(input.saleAmount).toBe("");
  });
});

describe("resetPicks", () => {
  it("a changed quantity drops the manual choice of that component only", () => {
    const kit: KitRow[] = [
      { componentId: "fan", quantity: "3", manual: true, picks: { a: 2 } },
      { componentId: "psu", quantity: "1", manual: true, picks: { b: 1 } },
    ];
    expect(resetPicks(kit, "fan")).toEqual([
      { componentId: "fan", quantity: "3", manual: false, picks: {} },
      { componentId: "psu", quantity: "1", manual: true, picks: { b: 1 } },
    ]);
  });
});

describe("toOrderPatch (AC-21, AC-22, AC-67)", () => {
  it("before shipping the patch carries the kit and the weight with the fields", () => {
    const patch = toOrderPatch(state({ saleAmount: "1500", trackingNumber: "NP1" }), { limited: false });
    expect(patch).toMatchObject({ saleAmount: "1500", printWeight: "120", trackingNumber: "NP1", sourceId: "olx", customerName: "Test", taxExempt: false });
    expect(patch.items).toEqual([{ componentId: "fan", quantity: 3 }]);
  });

  it("after shipping it carries only the fields: no kit and no weight can reach the server", () => {
    const patch = toOrderPatch(state(), { limited: true });
    expect(patch).not.toHaveProperty("items");
    expect(patch).not.toHaveProperty("printWeight");
    expect(patch).toMatchObject({ saleAmount: "1700", sourceId: "olx", taxExempt: false });
  });

  it("a cleared tracking number or customer is sent as null, so it is really cleared", () => {
    const patch = toOrderPatch(state({ customerName: " ", trackingNumber: "" }), { limited: true });
    expect(patch.customerName).toBeNull();
    expect(patch.trackingNumber).toBeNull();
  });
});

describe("state from an order", () => {
  it("writes weight and money as the text of the fields", async () => {
    const { orderToFormState } = await import("./order-form");
    expect(
      orderToFormState({ items: [{ componentId: "fan", quantity: 3 }], printWeightDg: 1200, saleAmountKop: 170050, sourceId: "olx", customerName: null, trackingNumber: "NP1", taxExempt: true }),
    ).toEqual({
      presetId: "",
      kit: [{ componentId: "fan", quantity: "3", manual: false, picks: {} }],
      printWeight: "120,0",
      saleAmount: "1700,50",
      sourceId: "olx",
      customerName: "",
      trackingNumber: "NP1",
      taxExempt: true,
    });
  });
});

describe("readPreviewReply (review R5, AC-75, AC-10)", () => {
  const money = { printCostKop: 0, costKop: 8500, netProfitKop: 100, payoutKop: 0, payoutBelowThreshold: true };

  it("keeps the calculation of a good answer and no failure", () => {
    expect(readPreviewReply({ preview: money })).toEqual({ calc: money, failure: null });
  });

  it("drops the numbers of an answer with an error and keeps its message, so no zero is shown as a result", () => {
    const reply = { error: { code: "validation.sale_amount", message: "Сума продажу має мати не більше двох знаків після коми" } };
    expect(readPreviewReply(reply)).toEqual({ calc: null, failure: "Сума продажу має мати не більше двох знаків після коми" });
  });
});
