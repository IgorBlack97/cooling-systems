import type { ListFilters } from "./list-filters";
import { STATUS_LABELS } from "./order";
import type { OrderState } from "./rules";

// The row colours of the owner's spreadsheet: yellow, green and blue.
export const ORDER_TONES = ["waiting", "done", "paid"] as const;
export type OrderTone = (typeof ORDER_TONES)[number];

export const TONE_LABELS: Record<OrderTone, string> = {
  waiting: STATUS_LABELS.in_progress,
  done: STATUS_LABELS.done,
  paid: "Виконане й виплачене",
};

// The list filters that leave the orders of one colour.
export const TONE_FILTERS: Record<OrderTone, Pick<ListFilters, "status" | "paid">> = {
  waiting: { status: "in_progress" },
  done: { status: "done", paid: "unpaid" },
  paid: { status: "done", paid: "paid" },
};

// Null for an order that is out of work: it was cancelled or deleted.
export function orderTone({ status, paidAt, deletedAt }: OrderState): OrderTone | null {
  if (deletedAt || status === "cancelled") return null;
  // Blue means done and paid, so a payment in advance does not change the colour.
  if (status === "in_progress") return "waiting";
  return paidAt ? "paid" : "done";
}
