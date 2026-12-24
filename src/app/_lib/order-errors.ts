import { AppError } from "../../shared/errors";

export type OrderField = "source" | "saleAmount" | "printWeight" | "items";
export type FormResult = { fieldErrors?: Partial<Record<OrderField, string>>; alert?: string };

const FIELD_OF: Record<string, OrderField> = {
  "validation.source": "source",
  "validation.sale_amount": "saleAmount",
  "validation.print_weight": "printWeight",
  "validation.items": "items",
};

/** A validation error goes next to its field; anything else (a shortage, a locked order) is a message above the form. */
export function toFormResult(error: unknown): FormResult {
  if (!(error instanceof AppError)) throw error;
  const field = FIELD_OF[error.code];
  return field ? { fieldErrors: { [field]: error.message } } : { alert: error.message };
}
