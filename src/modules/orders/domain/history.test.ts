import { expect, test } from "vitest";
import type { OrderPart } from "@/modules/inventory";
import { changeText, describeChange, eventTitle, type Snapshot } from "./history";

const part = (batchId: number, quantity: number, name = "Cooler 92"): OrderPart => ({
  batchId,
  quantity,
  name,
  kind: "cooler",
  shop: null,
  priceMode: "unit",
  priceAmount: "130.00",
  batchQuantity: 40,
});

// All data here is invented.
const order: Snapshot = {
  status: "accepted",
  paidAt: null,
  deletedAt: null,
  ttn: "TEST-1",
  kitName: null,
  customerName: "Test Olena",
  phone: null,
  source: null,
  comment: null,
  kitCount: 1,
  weightGrams: "120.00",
  salePrice: "1600.00",
  gramPrice: "0.6000",
  taxPercent: "7.00",
  taxExempt: false,
  ownerFeePerKit: "100.00",
  extraCost: "0.00",
  contractorManual: null,
  parts: [part(1, 3)],
};
const now = new Date("2026-12-31T10:00:00Z");

test("records nothing when nothing has changed", () => {
  expect(describeChange(order, { ...order, parts: [part(1, 3)] })).toBeNull();
  // The mark was set again.
  expect(describeChange({ ...order, paidAt: now }, { ...order, paidAt: new Date(0) })).toBeNull();
});

test.each([
  ["Позначено як «Відправлене»", order, { status: "shipped" }],
  ["Позначено виплату підряднику", { ...order, status: "done" }, { paidAt: now }],
  ["Знято позначку виплати", { ...order, paidAt: now }, { paidAt: null }],
  ["Скасовано замовлення", order, { status: "cancelled", salePrice: "0.00" }],
  ["Видалено замовлення", order, { deletedAt: now }],
  ["Змінено замовлення", order, { ttn: "TEST-2" }],
] as [string, Snapshot, Partial<Snapshot>][])("%s", (title, before, patch) => {
  expect(eventTitle(describeChange(before, { ...before, ...patch })!)).toBe(title);
});

test("lists every changed field as the form shows it", () => {
  const after: Snapshot = {
    ...order,
    ttn: "TEST-2",
    source: "olx",
    customerName: null,
    weightGrams: "130.50",
    salePrice: "1700.00",
    gramPrice: "0.7000",
    taxExempt: true,
    contractorManual: "500.00",
  };
  const lines = describeChange(order, after)!.changes.map((change) => Object.values(changeText(change)).join(" | "));

  expect(lines).toEqual([
    "ТТН | TEST-1 | TEST-2",
    "Клієнт | Test Olena | —",
    "Джерело | — | ОЛХ",
    "Вага | 120 г | 130,5 г",
    "Ціна продажу | 1600,00 грн | 1700,00 грн",
    "Ціна грама | 0,60 грн | 0,70 грн",
    "Без податку | ні | так",
    "Своя сума підряднику | автоматична | 500,00 грн",
  ]);
});

test("names the parts that were added, removed or counted anew", () => {
  const before = { ...order, parts: [part(1, 3), part(2, 1, "Cooler 80")] };
  const after = { ...order, parts: [part(1, 4), part(3, 2, "Cooler 120")] };

  expect(describeChange(before, after)!.changes.map(changeText)).toEqual([
    { label: "Кулер «Cooler 92»", from: "3 шт.", to: "4 шт." },
    { label: "Кулер «Cooler 80»", from: "1 шт.", to: "0 шт." },
    { label: "Кулер «Cooler 120»", from: "0 шт.", to: "2 шт." },
  ]);
});
