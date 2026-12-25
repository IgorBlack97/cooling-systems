import { z } from "zod";
import { parseDecimal } from "@/shared/money";

export type FieldErrors = Record<string, string>;

export type ActionResult<T = null> =
  | { ok: true; data: T }
  | { ok: false; fieldErrors: FieldErrors; message: string };

// The first message of each field, keyed by its dotted path.
export function fieldErrorsFrom(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    errors[issue.path.join(".")] ??= issue.message;
  }
  return errors;
}

// A non-negative amount typed by the user, rounded to the scale of its DECIMAL column.
export function decimalField(message: string, { max, scale }: { max: string; scale: number }) {
  return z.string({ error: message }).transform((input, context) => {
    const value = parseDecimal(input);
    if (!value || value.isNegative() || value.greaterThan(max)) {
      context.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    return value.toFixed(scale);
  });
}

export function integerField(message: string, { min }: { min: number }) {
  return z.string({ error: message }).transform((input, context) => {
    const text = input.trim();
    const value = Number(text);
    // The upper bound keeps the number inside a MySQL INT.
    if (!/^\d+$/.test(text) || value < min || value > 2_147_483_647) {
      context.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    return value;
  });
}
