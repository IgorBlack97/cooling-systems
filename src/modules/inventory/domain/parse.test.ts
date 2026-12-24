import { describe, expect, it } from "vitest";
import { AppError } from "../../../shared/errors";
import { parseQuantity, parseUnitPriceKop } from "./parse";

const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as AppError).code;
  }
  return null;
};

describe("parseQuantity (AC-06)", () => {
  it.each([["20", 20], [" 7 ", 7], ["3.0", 3]])("%j → %i", (raw, expected) => expect(parseQuantity(raw)).toBe(expected));
  it.each(["0", "-1", "1.5", "1,5", "abc", "", "  ", "1e3"])("rejects %j", (raw) => {
    expect(codeOf(() => parseQuantity(raw))).toBe("validation.quantity");
  });
});

describe("parseUnitPriceKop (AC-05, AC-06)", () => {
  it.each([["85", 8500], ["85,5", 8550], ["85.50", 8550], ["0", 0], [" 0,01 ", 1], ["1234,56", 123456]])("%j → %i kopecks", (raw, expected) => {
    expect(parseUnitPriceKop(raw)).toBe(expected);
  });
  it("a negative price says it cannot be negative", () => {
    expect(codeOf(() => parseUnitPriceKop("-1"))).toBe("validation.unit_price");
    try {
      parseUnitPriceKop("-5");
    } catch (e) {
      expect((e as AppError).message).toBe("Ціна не може бути від'ємною");
    }
  });
  it.each(["abc", "", "1,234", "1e3", "1..2"])("rejects %j as validation.unit_price", (raw) => {
    expect(codeOf(() => parseUnitPriceKop(raw))).toBe("validation.unit_price");
  });
});
