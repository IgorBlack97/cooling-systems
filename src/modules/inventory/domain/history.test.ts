import { expect, test } from "vitest";
import type { Batch } from "./batch";
import { batchChanges, batchChangeText, batchEventTitle } from "./history";

const batch: Batch = {
  id: 1,
  kind: "cooler",
  name: "Cooler 92",
  shop: null,
  trackingNumbers: [],
  quantity: 40,
  remaining: 27,
  correction: 0,
  priceMode: "total",
  priceAmount: "5213.00",
  receivedAt: new Date("2027-01-01"),
  writtenOffAt: null,
};

test("an edit lists only what it changed, in words (AC-37)", () => {
  const after: Batch = { ...batch, name: "Cooler 80", shop: "Shop", trackingNumbers: ["LP1", "LP2"], priceMode: "unit", priceAmount: "130.00", remaining: 25 };

  expect(batchChanges(batch, after).map(batchChangeText)).toEqual([
    { label: "Назва", from: "Cooler 92", to: "Cooler 80" },
    { label: "Магазин", from: "—", to: "Shop" },
    { label: "Трек-номери", from: "—", to: "LP1, LP2" },
    { label: "Ціна", from: "5213,00 грн за все", to: "130,00 грн за штуку" },
    { label: "Залишок", from: "27 шт.", to: "25 шт." },
  ]);
  expect(batchChanges(batch, { ...batch })).toEqual([]);
});

test("a title tells how many units were moved", () => {
  expect(batchEventTitle({ kind: "written_off", quantity: 2 })).toBe("Списано залишок: 2 шт.");
  // True also for a batch that is still on the way.
  expect(batchEventTitle({ kind: "restored", quantity: 2 })).toBe("Скасовано списання: 2 шт.");
  expect(batchEventTitle({ kind: "edited", quantity: null })).toBe("Змінено партію");
});
