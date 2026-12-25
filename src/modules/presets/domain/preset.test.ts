import { expect, test } from "vitest";
import { fieldErrorsFrom } from "@/shared/lib/validation";
import { presetSchema } from "./preset";

const valid = {
  name: " Three coolers ",
  weightGrams: "120,5",
  counts: { cooler: "3", control_board: "1", power_supply: "1", accessory: "0" },
};

test("accepts a preset with a kind it does not use (AC-30)", () => {
  expect(presetSchema.parse(valid)).toEqual({
    name: "Three coolers",
    weightGrams: "120.50",
    counts: { cooler: 3, control_board: 1, power_supply: 1, accessory: 0 },
  });
});

test.each([
  ["name", { name: " " }],
  ["weightGrams", { weightGrams: "" }],
  ["counts.cooler", { counts: { ...valid.counts, cooler: "1,5" } }],
  ["counts.accessory", { counts: { ...valid.counts, accessory: "" } }],
])("refuses a wrong %s (AC-30)", (field, patch) => {
  const result = presetSchema.safeParse({ ...valid, ...patch });

  expect(Object.keys(fieldErrorsFrom(result.error!))).toEqual([field]);
});
