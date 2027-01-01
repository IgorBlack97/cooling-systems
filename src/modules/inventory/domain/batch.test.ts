import { describe, expect, test } from "vitest";
import { fieldErrorsFrom } from "@/shared/lib/validation";
import {
  type Batch,
  batchEditSchema,
  batchSchema,
  batchStatus,
  editedBatch,
  linkedPrices,
  stockWarning,
  totalRemaining,
} from "./batch";

const valid = {
  kind: "cooler",
  name: " Кулер 92 мм ",
  shop: "",
  quantity: "40",
  priceMode: "total",
  priceAmount: "5213,00",
};

describe("batchSchema", () => {
  test("normalises a valid batch", () => {
    expect(batchSchema.parse(valid)).toEqual({
      kind: "cooler",
      name: "Кулер 92 мм",
      shop: null,
      quantity: 40,
      priceMode: "total",
      priceAmount: "5213.00",
    });
  });

  test("accepts a zero price", () => {
    expect(batchSchema.safeParse({ ...valid, priceAmount: "0" }).success).toBe(true);
  });

  test.each([
    ["name", "  "],
    ["quantity", "0"],
    ["quantity", "1,5"],
    ["priceAmount", "-1"],
    ["priceAmount", ""],
  ])("refuses %s = %j (AC-03)", (field, value) => {
    const result = batchSchema.safeParse({ ...valid, [field]: value });

    expect(Object.keys(fieldErrorsFrom(result.error!))).toEqual([field]);
  });
});

describe("linkedPrices (AC-02)", () => {
  test("derives the unit price from the total", () => {
    expect(linkedPrices("40", "total", "5213,00")).toEqual({ total: "5213,00", unit: "130,33" });
  });

  test("derives the total from the unit price", () => {
    expect(linkedPrices("40", "unit", "130,5")).toEqual({ total: "5220,00", unit: "130,5" });
  });

  test("keeps the price entered last when the quantity changes", () => {
    expect(linkedPrices("10", "unit", "130")).toEqual({ total: "1300,00", unit: "130" });
    expect(linkedPrices("10", "total", "130")).toEqual({ total: "130", unit: "13,00" });
  });

  test.each(["", "0", "1.5"])("leaves the other price empty for the quantity %j", (quantity) => {
    expect(linkedPrices(quantity, "total", "100")).toEqual({ total: "100", unit: "" });
  });
});

test("a batch with nothing left is used up (AC-04)", () => {
  expect(batchStatus(0)).toBe("used");
  expect(batchStatus(1)).toBe("active");
});

describe("stock correction", () => {
  test("accumulates the difference (AC-28)", () => {
    const data = batchSchema.parse(valid);
    const batch: Batch = { id: 1, ...data, remaining: 0, correction: 0, writtenOffAt: null };

    const raised = editedBatch(batch, { ...data, remaining: 10 });
    expect(raised).toMatchObject({ remaining: 10, correction: 10 });
    expect(editedBatch(raised, { ...data, remaining: 7 })).toMatchObject({ remaining: 7, correction: 7 });
    expect(editedBatch(raised, data)).toEqual(raised);
  });

  test("accepts zero", () => {
    expect(batchEditSchema.parse({ ...valid, remaining: "0" }).remaining).toBe(0);
  });

  test.each(["", "1,5", "-1"])("refuses the stock %j (AC-29)", (remaining) => {
    const result = batchEditSchema.safeParse({ ...valid, remaining });

    expect(fieldErrorsFrom(result.error!)).toEqual({ remaining: "Залишок — ціле число від 0" });
  });
});

test("sums the stock of one kind across its batches (AC-04)", () => {
  expect(totalRemaining([{ remaining: 27 }, { remaining: 0 }, { remaining: 5 }])).toBe(32);
  expect(totalRemaining([])).toBe(0);
});

test.each([
  [[], null],
  [[0], "out"],
  [[0, 4], "low"],
  [[2, 3], null],
])("warns about the stock %j: %s", (remaining, warning) => {
  expect(stockWarning(remaining.map((units) => ({ remaining: units })))).toBe(warning);
});
