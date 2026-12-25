import { describe, expect, test } from "vitest";
import { amountsChanged, refusal } from "./rules";

const live = { status: "in_progress", paidAt: null, deletedAt: null } as const;
const paid = { ...live, paidAt: new Date() };
const cancelled = { ...live, status: "cancelled" } as const;
const deleted = { ...live, deletedAt: new Date() };

test("a live order accepts every action", () => {
  for (const action of ["edit", "amounts", "status", "paid", "cancel", "delete"] as const) {
    expect(refusal(live, action)).toBeNull();
  }
});

test("a paid order freezes only the amounts (AC-17)", () => {
  expect(refusal(paid, "amounts")).toBe("Суми виплаченого замовлення незмінні, спершу зніміть позначку.");
  for (const action of ["edit", "status", "paid", "cancel", "delete"] as const) {
    expect(refusal(paid, action)).toBeNull();
  }
});

test("a cancelled order can only be deleted (AC-19)", () => {
  for (const action of ["edit", "amounts", "status", "paid", "cancel"] as const) {
    expect(refusal(cancelled, action)).toBe("Скасоване замовлення не відновлюється, створіть нове.");
  }
  expect(refusal(cancelled, "delete")).toBeNull();
});

test("a deleted order refuses everything", () => {
  for (const action of ["edit", "amounts", "status", "paid", "cancel", "delete"] as const) {
    expect(refusal(deleted, action)).toBe("Видалене замовлення не змінюється.");
  }
});

describe("amountsChanged", () => {
  const saved = {
    weightGrams: "120.00",
    kitCount: 1,
    salePrice: "1600.00",
    gramPrice: "0.6000",
    taxPercent: "7.00",
    taxExempt: false,
    ownerFeePerKit: "100.00",
    extraCost: "0.00",
    contractorManual: null,
    parts: [
      { batchId: 1, quantity: 3 },
      { batchId: 2, quantity: 1 },
    ],
  };

  test("is false for the same numbers in another order of parts", () => {
    expect(amountsChanged(saved, { ...saved, parts: [...saved.parts].reverse() })).toBe(false);
  });

  test.each([
    { weightGrams: "121.00" },
    { kitCount: 2 },
    { salePrice: "1.00" },
    { gramPrice: "0.7000" },
    { taxPercent: "8.00" },
    { taxExempt: true },
    { ownerFeePerKit: "90.00" },
    { extraCost: "1.00" },
    { contractorManual: "0.00" },
    { parts: [{ batchId: 1, quantity: 3 }] },
    { parts: [{ batchId: 1, quantity: 2 }, { batchId: 2, quantity: 1 }] },
  ])("is true for %j", (patch) => {
    expect(amountsChanged(saved, { ...saved, ...patch })).toBe(true);
  });
});
