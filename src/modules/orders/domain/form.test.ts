import { expect, test } from "vitest";
import { exemptionPatch, newOrderValues, orderValues, previewAmounts } from "./form";
import { orderSchema } from "./order-schema";
import { amountsChanged } from "./rules";

const values = newOrderValues({ gramPrice: "0.6000", taxPercent: "7.00", ownerFeePerKit: "100.00" });

test("prefills the rates from the settings (AC-07, AC-22)", () => {
  expect(values).toMatchObject({
    gramPrice: "0,60",
    taxPercent: "7",
    ownerFeePerKit: "100,00",
    kitCount: "1",
    taxExempt: false,
    contractorManual: "",
    parts: [],
  });
});

test("previews with the same formula as the server", () => {
  const part = { priceMode: "unit", priceAmount: "720.00", batchQuantity: 1, quantity: 1 } as const;

  expect(previewAmounts({ ...values, weightGrams: "120", salePrice: "1600" }, [part])).toEqual({
    cost: "792.00",
    afterTax: "1488.00",
    margin: "696.00",
    contractorAuto: "596.00",
  });
});

test("counts an empty field as zero while the owner is typing", () => {
  expect(previewAmounts(values, [])).toMatchObject({ cost: "0.00", contractorAuto: "-100.00" });
});

test.each([
  ["weightGrams", "abc"],
  ["salePrice", "-1"],
  ["taxPercent", "120"],
  ["extraCost", "-1"],
  ["kitCount", "1,5"],
])("shows nothing instead of a wrong number for %s = %j", (field, value) => {
  expect(previewAmounts({ ...values, [field]: value }, [])).toBeNull();
});

test.each(["", "abc", "120", "7,125"])("an exemption replaces the rate %j, which cannot be saved (AC-12)", (taxPercent) => {
  expect(exemptionPatch({ ...values, taxPercent }, true, "7")).toEqual({ taxExempt: true, taxPercent: "7" });
});

test("an exemption keeps a rate of the order's own (AC-12)", () => {
  expect(exemptionPatch({ ...values, taxPercent: "7,25" }, true, "7")).toEqual({ taxExempt: true });
  expect(exemptionPatch({ ...values, taxPercent: "7,125" }, false, "7")).toEqual({ taxExempt: false });
});

test("an opened order shows its saved values, unchanged when saved again (AC-16, AC-17)", () => {
  const order = {
    ttn: "TEST-1",
    kitName: null,
    customerName: "Test",
    phone: null,
    source: null,
    comment: null,
    kitCount: 2,
    weightGrams: "120.00",
    salePrice: "1600.00",
    gramPrice: "0.1250",
    taxPercent: "7.00",
    taxExempt: true,
    ownerFeePerKit: "90.00",
    extraCost: "0.00",
    contractorManual: "-40.50",
  };

  const values = orderValues(order, [{ batchId: 5, quantity: 3 }]);
  const parsed = orderSchema.parse(values);

  expect(values).toMatchObject({ gramPrice: "0,125", source: "", kitName: "", parts: [{ batchId: 5, quantity: "3" }] });
  expect(amountsChanged({ ...order, parts: [{ batchId: 5, quantity: 3 }] }, parsed)).toBe(false);
});
