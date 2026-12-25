import { expect, test } from "vitest";
import { fieldErrorsFrom } from "@/shared/lib/validation";
import { presetSchema } from "./preset";

const valid = {
  name: " Three coolers ",
  weightGrams: "120,5",
  counts: { cooler: "3", control_board: "1", power_supply: "1", plug: "0", extension_cord: "2" },
};

test("accepts a preset with a kind it does not use (AC-30)", () => {
  expect(presetSchema.parse(valid)).toEqual({
    name: "Three coolers",
    weightGrams: "120.50",
    counts: { cooler: 3, control_board: 1, power_supply: 1, plug: 0, extension_cord: 2 },
  });
});

test.each([
  ["name", { name: " " }],
  ["weightGrams", { weightGrams: "" }],
  ["counts.cooler", { counts: { ...valid.counts, cooler: "1,5" } }],
  ["counts.plug", { counts: { ...valid.counts, plug: "" } }],
])("refuses a wrong %s (AC-30)", (field, patch) => {
  const result = presetSchema.safeParse({ ...valid, ...patch });

  expect(Object.keys(fieldErrorsFrom(result.error!))).toEqual([field]);
});
