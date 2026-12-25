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

export function scaleMessage(scale: number): string {
  return `Не більше ${scale} знаків після коми`;
}

// A non-negative amount typed by the user. More decimals than its DECIMAL column holds
// are refused: rounding them would save another number than the form showed.
export function decimalField(message: string, { max, scale }: { max: string; scale: number }) {
  return z.string({ error: message }).transform((input, context) => {
    const value = parseDecimal(input);
    if (!value || value.isNegative() || value.greaterThan(max)) {
      context.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    if (value.decimalPlaces() > scale) {
      context.addIssue({ code: "custom", message: scaleMessage(scale) });
      return z.NEVER;
    }
    return value.toFixed(scale);
  });
}

// The default upper bound keeps the number inside a MySQL INT.
export function integerField(message: string, { min, max = 2_147_483_647 }: { min: number; max?: number }) {
  return z.string({ error: message }).transform((input, context) => {
    const text = input.trim();
    const value = Number(text);
    if (!/^\d+$/.test(text) || value < min || value > max) {
      context.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    return value;
  });
}
