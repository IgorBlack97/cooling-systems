import { describe, expect, it } from "vitest";
import { isLowStock, selectLowStock } from "./low-stock";

describe("isLowStock", () => {
  it("AC-36: remaining below the threshold is low", () => expect(isLowStock(2, 3)).toBe(true));
  it("AC-66: remaining equal to the threshold is low", () => expect(isLowStock(3, 3)).toBe(true));
  it("above the threshold is not low", () => expect(isLowStock(4, 3)).toBe(false));
  it("AC-36: a component without a threshold is never low", () => {
    expect(isLowStock(0, null)).toBe(false);
  });
  it("a zero threshold means only an empty component is low", () => {
    expect(isLowStock(0, 0)).toBe(true);
    expect(isLowStock(1, 0)).toBe(false);
  });
});

describe("selectLowStock", () => {
  it("keeps only the low ones, in the given order, with their threshold", () => {
    const rows = [
      { componentId: "a", name: "A", remaining: 2, lowStockThreshold: 3 },
      { componentId: "b", name: "B", remaining: 9, lowStockThreshold: 3 },
      { componentId: "c", name: "C", remaining: 0, lowStockThreshold: null },
      { componentId: "d", name: "D", remaining: 3, lowStockThreshold: 3 },
    ];
    expect(selectLowStock(rows)).toEqual([
      { componentId: "a", name: "A", remaining: 2, threshold: 3 },
      { componentId: "d", name: "D", remaining: 3, threshold: 3 },
    ]);
  });
});
