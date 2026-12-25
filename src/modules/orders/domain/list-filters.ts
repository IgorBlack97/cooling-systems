import { ORDER_STATUSES, type OrderStatus } from "./order";

export type ListFilters = {
  search?: string;
  status?: OrderStatus;
  paid?: "paid" | "unpaid";
  // Deleted orders are shown only on their own, never mixed with live ones.
  deleted?: boolean;
};

export function parseListFilters(params: Record<string, string | string[] | undefined>): ListFilters {
  const { q, status, paid, deleted } = params;
  return {
    search: typeof q === "string" ? q.trim() || undefined : undefined,
    status: ORDER_STATUSES.find((value) => value === status),
    paid: paid === "paid" || paid === "unpaid" ? paid : undefined,
    deleted: deleted === "1",
  };
}

export function isFiltered(filters: ListFilters): boolean {
  return Boolean(filters.search || filters.status || filters.paid || filters.deleted);
}
