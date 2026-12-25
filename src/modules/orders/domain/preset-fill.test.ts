import { expect, test } from "vitest";
import { newOrderValues } from "./form";
import type { PartOption } from "./part-options";
import { fillFromPreset, refillPatch } from "./preset-fill";

const preset = {
  id: 1,
  name: "Three coolers",
  weightGrams: "120.50",
  counts: { cooler: 3, control_board: 1, power_supply: 0, plug: 0, extension_cord: 0 },
};

const option = (batchId: number, kind: PartOption["kind"], available: number): PartOption => ({
  batchId,
  kind,
  name: `Batch ${batchId}`,
  priceMode: "unit",
  priceAmount: "100.00",
  batchQuantity: 40,
  available,
});

// Newest first, as the stock query returns them.
const options = [
  option(5, "power_supply", 9),
  option(4, "cooler", 10),
  option(3, "control_board", 1),
  option(2, "cooler", 2),
  option(1, "cooler", 0),
];

const rates = { gramPrice: "0.60", taxPercent: "7", ownerFeePerKit: "100" };

test("takes parts from the oldest batches first and skips empty ones (AC-31)", () => {
  expect(fillFromPreset(preset, "1", options)).toEqual({
    patch: {
      kitName: "Three coolers",
      weightGrams: "120,5",
      parts: [
        { batchId: 2, quantity: "2" },
        { batchId: 4, quantity: "1" },
        { batchId: 3, quantity: "1" },
      ],
    },
    missing: [],
  });
});

test("takes what is left and reports the rest (AC-32)", () => {
  const { patch, missing } = fillFromPreset(preset, "5", options);

  expect(patch.parts).toEqual([
    { batchId: 2, quantity: "2" },
    { batchId: 4, quantity: "10" },
    { batchId: 3, quantity: "1" },
  ]);
  expect(missing).toEqual([
    { kind: "cooler", quantity: 3 },
    { kind: "control_board", quantity: 4 },
  ]);
});

test.each(["", "0", "abc"])("counts an unfinished kit count %j as one", (kitCount) => {
  expect(fillFromPreset(preset, kitCount, options).patch.weightGrams).toBe("120,5");
});

test("a new kit count refills only what was not edited (AC-33)", () => {
  const last = fillFromPreset(preset, "1", options);
  const next = fillFromPreset(preset, "2", options);
  const values = { ...newOrderValues(rates), ...last.patch };

  expect(refillPatch(values, last, next)).toEqual({ weightGrams: "241", parts: next.patch.parts });
  expect(refillPatch({ ...values, weightGrams: "130" }, last, next)).toEqual({ parts: next.patch.parts });
  expect(refillPatch({ ...values, parts: [...values.parts] }, last, next)).toEqual({ weightGrams: "241" });
});
