import type { OrderStatus } from "./order";

export type ListFilters = {
  search?: string;
  status?: OrderStatus;
  paid?: "paid" | "unpaid";
  // Deleted orders are shown only on their own, never mixed with live ones.
  deleted?: boolean;
};
