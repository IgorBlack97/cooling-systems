import { describe, expect, it } from "vitest";
import { AppError } from "./errors";
import { divRoundHalfUp } from "./money";

describe("divRoundHalfUp", () => {
  it("rounds an exact half up", () => {
    expect(divRoundHalfUp(5, 2)).toBe(3);
    expect(divRoundHalfUp(7, 2)).toBe(4);
    expect(divRoundHalfUp(1, 2)).toBe(1);
  });

  it("rounds below half down and above half up", () => {
    expect(divRoundHalfUp(10, 3)).toBe(3);
    expect(divRoundHalfUp(11, 3)).toBe(4);
  });

  it("is exact when divisible", () => {
    expect(divRoundHalfUp(9, 3)).toBe(3);
    expect(divRoundHalfUp(0, 7)).toBe(0);
  });

  it("stays exact for products beyond float rounding noise", () => {
    expect(divRoundHalfUp(123456 * 93, 100)).toBe(114814); // 114814.08
    expect(divRoundHalfUp(1005 * 93, 100)).toBe(935); // 934.65 -> 935
  });

  it("rejects negative operands with an AppError", () => {
    expect(() => divRoundHalfUp(-1, 2)).toThrowError(AppError);
    try {
      divRoundHalfUp(1, -2);
    } catch (e) {
      expect((e as AppError).code).toBe("money.negative_operand");
    }
  });

  it("rejects a zero divisor", () => {
    expect(() => divRoundHalfUp(1, 0)).toThrowError(AppError);
  });
});
