import { AppError } from "./errors";

/** ⌊(a + b/2) / b⌋ for non-negative integers: half rounds up, no floats in the rounding step. */
export function divRoundHalfUp(a: number, b: number): number {
  if (a < 0 || b < 0) {
    throw new AppError("money.negative_operand", "Negative operands are not supported in money rounding");
  }
  if (b === 0) {
    throw new AppError("money.zero_divisor", "Division by zero in money rounding");
  }
  return Math.floor((2 * a + b) / (2 * b));
}
