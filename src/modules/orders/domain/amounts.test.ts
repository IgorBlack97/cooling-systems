import { describe, expect, test } from "vitest";
import { type AmountsInput, calculateAmounts } from "./amounts";

const parts = [
  { priceMode: "unit", priceAmount: "130.00", batchQuantity: 10, quantity: 3 },
  { priceMode: "unit", priceAmount: "180.00", batchQuantity: 5, quantity: 1 },
  { priceMode: "unit", priceAmount: "150.00", batchQuantity: 5, quantity: 1 },
] as const;

const input: AmountsInput = {
  weightGrams: "120",
  gramPrice: "0.60",
  salePrice: "1600",
  taxPercent: "7",
  taxExempt: false,
  ownerFeePerKit: "100",
  extraCost: "0",
  kitCount: 1,
  parts: [...parts],
};

test("calculates the spreadsheet example (AC-07)", () => {
  expect(calculateAmounts(input)).toEqual({
    cost: "792.00",
    afterTax: "1488.00",
    margin: "696.00",
    contractorAuto: "596.00",
  });
});

test("tax exemption keeps the whole price (AC-12)", () => {
  expect(calculateAmounts({ ...input, taxExempt: true })).toMatchObject({ afterTax: "1600.00", margin: "808.00" });
});

test("extra spending is part of the cost (AC-34)", () => {
  expect(calculateAmounts({ ...input, extraCost: "49.85" })).toEqual({
    cost: "841.85",
    afterTax: "1488.00",
    margin: "646.15",
    contractorAuto: "546.15",
  });
});

test("takes the owner fee for every kit (AC-08)", () => {
  expect(calculateAmounts({ ...input, kitCount: 2 }).contractorAuto).toBe("496.00");
});

test("a fee above the margin gives a negative amount (AC-15)", () => {
  const amounts = calculateAmounts({ ...input, salePrice: "60", weightGrams: "0", parts: [], taxPercent: "0" });

  expect(amounts).toMatchObject({ margin: "60.00", contractorAuto: "-40.00" });
});

describe("rounding", () => {
  test("rounds the total, not the unit price", () => {
    const amounts = calculateAmounts({
      ...input,
      weightGrams: "0",
      parts: [{ priceMode: "total", priceAmount: "100.00", batchQuantity: 3, quantity: 3 }],
    });

    expect(amounts.cost).toBe("100.00");
  });

  test("derives margin from the rounded numbers shown to the owner", () => {
    const amounts = calculateAmounts({
      ...input,
      salePrice: "10.01",
      taxPercent: "50",
      weightGrams: "1",
      gramPrice: "0.0050",
      parts: [],
    });

    expect(amounts).toMatchObject({ cost: "0.01", afterTax: "5.01", margin: "5.00" });
  });
});
