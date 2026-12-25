import { expect, test } from "vitest";
import { fieldErrorsFrom } from "@/shared/lib/validation";
import { orderSchema } from "./order-schema";

const required = { ttn: "TEST-1", weightGrams: "120", kitCount: "1", salePrice: "1600" };
const form = {
  kitName: "",
  customerName: "",
  phone: "",
  source: "",
  comment: "",
  ...required,
  gramPrice: "0,60",
  taxPercent: "7",
  taxExempt: false,
  ownerFeePerKit: "100",
  extraCost: "",
  contractorManual: "",
  parts: [] as { batchId: number; quantity: string }[],
};

const errorsOf = (input: unknown) => Object.keys(fieldErrorsFrom(orderSchema.safeParse(input).error!));

test("accepts an order with only the required fields and no parts (AC-26)", () => {
  expect(orderSchema.parse(form)).toMatchObject({
    ttn: "TEST-1",
    kitName: null,
    source: null,
    comment: null,
    kitCount: 1,
    weightGrams: "120.00",
    contractorManual: null,
    parts: [],
  });
});

test.each([
  ["ttn", " "],
  ["weightGrams", ""],
  ["weightGrams", "-5"],
  ["salePrice", ""],
  ["salePrice", "-1"],
  ["taxPercent", "-1"],
  ["taxPercent", "101"],
  ["gramPrice", "-1"],
  ["ownerFeePerKit", "-1"],
  ["extraCost", "-1"],
  ["extraCost", "abc"],
  ["kitCount", "0"],
  ["kitCount", "1,5"],
  ["source", "instagram"],
])("refuses %s = %j (AC-09)", (field, value) => {
  expect(errorsOf({ ...form, [field]: value })).toEqual([field]);
});

test.each([
  ["300", "300.00"],
  ["0", "0.00"],
  ["-40,5", "-40.50"],
])("accepts the manual contractor amount %j (AC-13, AC-15)", (input, stored) => {
  expect(orderSchema.parse({ ...form, contractorManual: input }).contractorManual).toBe(stored);
});

test.each([
  ["", "0.00"],
  ["49,85", "49.85"],
])("reads the extra spending %j as %s (AC-34)", (input, stored) => {
  expect(orderSchema.parse({ ...form, extraCost: input }).extraCost).toBe(stored);
});

test("points at the part with a wrong quantity", () => {
  expect(errorsOf({ ...form, parts: [{ batchId: 1, quantity: "0" }] })).toEqual(["parts.0.quantity"]);
});

test("refuses the same batch twice", () => {
  const parts = [
    { batchId: 1, quantity: "1" },
    { batchId: 1, quantity: "2" },
  ];

  expect(errorsOf({ ...form, parts })).toEqual(["parts"]);
});

test.each(["1001", "501234567"])("refuses an implausible number of kits %j", (kitCount) => {
  expect(fieldErrorsFrom(orderSchema.safeParse({ ...form, kitCount }).error!)).toEqual({
    kitCount: "Комплектів — ціле число від 1 до 1000",
  });
});

test("refuses a manual amount with more than two decimals", () => {
  expect(errorsOf({ ...form, contractorManual: "1,005" })).toEqual(["contractorManual"]);
});
