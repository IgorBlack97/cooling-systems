import type { ListFilters } from "./list-filters";
import { STATUS_LABELS } from "./order";
import type { OrderState } from "./rules";

// Yellow, green, blue and red are the row colours of the owner's spreadsheet; purple is a shipped order.
export const ORDER_TONES = ["waiting", "shipped", "done", "paid", "cancelled"] as const;
export type OrderTone = (typeof ORDER_TONES)[number];

export const TONE_LABELS: Record<OrderTone, string> = {
  waiting: STATUS_LABELS.accepted,
  shipped: STATUS_LABELS.shipped,
  done: STATUS_LABELS.done,
  paid: "Виконане й виплачене",
  cancelled: STATUS_LABELS.cancelled,
};

// The list filters that leave the orders of one colour.
export const TONE_FILTERS: Record<OrderTone, Pick<ListFilters, "status" | "paid">> = {
  waiting: { status: "accepted" },
  shipped: { status: "shipped" },
  done: { status: "done", paid: "unpaid" },
  paid: { status: "done", paid: "paid" },
  cancelled: { status: "cancelled" },
};

// Null for a deleted order: it is only viewed.
export function orderTone({ status, paidAt, deletedAt }: OrderState): OrderTone | null {
  if (deletedAt) return null;
  if (status === "cancelled") return "cancelled";
  if (status === "accepted") return "waiting";
  // Blue means done and paid, so paying for a shipped order does not change its colour.
  if (status === "shipped") return "shipped";
  return paidAt ? "paid" : "done";
}
