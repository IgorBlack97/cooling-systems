import type { OrderState } from "./rules";

// The row colours of the owner's spreadsheet: yellow, green and blue.
export type OrderTone = "waiting" | "done" | "paid";

// Null for an order that is out of work: it was cancelled or deleted.
export function orderTone({ status, paidAt, deletedAt }: OrderState): OrderTone | null {
  if (deletedAt || status === "cancelled") return null;
  // Blue means done and paid, so a payment in advance does not change the colour.
  if (status === "in_progress") return "waiting";
  return paidAt ? "paid" : "done";
}
