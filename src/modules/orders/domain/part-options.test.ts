import { expect, test } from "vitest";
import { partOptions } from "./part-options";

const batch = {
  id: 1,
  kind: "cooler",
  name: "Cooler",
  shop: null,
  trackingNumbers: [] as string[],
  quantity: 40,
  remaining: 27,
  correction: 0,
  priceMode: "total",
  priceAmount: "5213.00",
  receivedAt: new Date("2027-01-01"),
  writtenOffAt: null,
} as const;

const held = {
  batchId: 1,
  kind: "cooler",
  name: "Cooler (old)",
  shop: null,
  priceMode: "unit",
  priceAmount: "100.00",
  batchQuantity: 40,
  quantity: 13,
} as const;

test("offers a batch with its current data", () => {
  expect(partOptions([batch], [])).toEqual([
    {
      batchId: 1,
      kind: "cooler",
      name: "Cooler",
      priceMode: "total",
      priceAmount: "5213.00",
      batchQuantity: 40,
      available: 27,
    },
  ]);
});

test("shows a held batch from the order's copy and counts its units as available", () => {
  expect(partOptions([batch], [held])).toMatchObject([
    { name: "Cooler (old)", priceAmount: "100.00", available: 40 },
  ]);
});

test("offers nothing of a written-off batch beyond what the order holds (AC-36)", () => {
  const writtenOff = { ...batch, writtenOffAt: new Date() };

  expect(partOptions([writtenOff], [])).toEqual([]);
  expect(partOptions([writtenOff], [held])).toMatchObject([{ batchId: 1, available: 13 }]);
});

test("offers nothing of a batch that is still on the way (AC-38)", () => {
  expect(partOptions([{ ...batch, receivedAt: null }], [])).toEqual([]);
  expect(partOptions([{ ...batch, receivedAt: null }], [held])).toMatchObject([{ batchId: 1, available: 13 }]);
});

test("keeps a held batch that no longer exists", () => {
  expect(partOptions([], [held])).toMatchObject([{ batchId: 1, name: "Cooler (old)", available: 13 }]);
});
