import { expect, test } from "vitest";
import { fieldErrorsFrom } from "@/shared/lib/validation";
import { settingsSchema } from "./settings";

const valid = { gramPrice: "0,60", taxPercent: "7", ownerFeePerKit: "100" };

test("accepts rates inside the limits", () => {
  expect(settingsSchema.parse({ ...valid, taxPercent: "100" })).toEqual({
    gramPrice: "0.6000",
    taxPercent: "100.00",
    ownerFeePerKit: "100.00",
  });
});

test.each([
  ["gramPrice", ""],
  ["gramPrice", "-1"],
  ["taxPercent", "100,01"],
  ["ownerFeePerKit", ""],
  ["ownerFeePerKit", "-100"],
])("refuses %s = %j (AC-23)", (field, value) => {
  const result = settingsSchema.safeParse({ ...valid, [field]: value });

  expect(Object.keys(fieldErrorsFrom(result.error!))).toEqual([field]);
});
