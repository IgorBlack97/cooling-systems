import { expect, test } from "vitest";
import type { OrderPart } from "@/modules/inventory";
import { duplicateValues } from "./duplicate";
import type { PartOption } from "./part-options";

const rates = { gramPrice: "0.70", taxPercent: "10", ownerFeePerKit: "150" };

const order = {
  status: "done",
  ttn: "TEST-1",
  kitName: "Kit",
  customerName: "Test Olena",
  phone: "+380000000000",
  source: "olx",
  comment: "Call first",
  kitCount: 2,
  weightGrams: "240.00",
  salePrice: "3200.00",
  gramPrice: "0.6000",
  taxPercent: "7.00",
  taxExempt: true,
  ownerFeePerKit: "100.00",
  extraCost: "50.00",
  contractorManual: "300.00",
} as const;

const part = (batchId: number, quantity: number): OrderPart => ({
  batchId,
  quantity,
  kind: "cooler",
  name: `Batch ${batchId}`,
  shop: null,
  priceMode: "unit",
  priceAmount: "100.00",
  batchQuantity: 40,
});

const option = (batchId: number, available: number): PartOption => ({ ...part(batchId, 0), available });

test("copies the kit and leaves the customer, one-off sums and old rates behind", () => {
  const { values, missing } = duplicateValues(order, [part(1, 6)], [option(1, 10)], rates);

  expect(values).toEqual({
    ttn: "",
    kitName: "Kit",
    customerName: "",
    phone: "",
    source: "",
    comment: "",
    kitCount: "2",
    weightGrams: "240",
    salePrice: "3200,00",
    gramPrice: "0,70",
    taxPercent: "10",
    taxExempt: true,
    ownerFeePerKit: "150,00",
    extraCost: "",
    contractorManual: "",
    parts: [{ batchId: 1, quantity: "6" }],
  });
  expect(missing).toEqual([]);
});

test("takes what the same batches still have and names the rest", () => {
  const { values, missing } = duplicateValues(order, [part(1, 6), part(2, 3), part(3, 1)], [option(1, 4), option(2, 0)], rates);

  expect(values.parts).toEqual([{ batchId: 1, quantity: "4" }]);
  expect(missing).toEqual([{ kind: "cooler", quantity: 6 }]);
});

test("the zeroed price of a cancelled order is not copied", () => {
  const { values } = duplicateValues({ ...order, status: "cancelled", salePrice: "0.00" }, [], [], rates);

  expect(values.salePrice).toBe("");
});
