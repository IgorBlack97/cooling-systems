import { ORDER_STATUSES, type OrderStatus } from "./order";

export type ListFilters = {
  search?: string;
  // "in_work" is accepted and shipped together: the orders behind the expected debt.
  status?: OrderStatus | "in_work";
  paid?: "paid" | "unpaid";
  // Deleted orders are shown only on their own, never mixed with live ones.
  deleted?: boolean;
};

export const STATUS_FILTERS = [...ORDER_STATUSES, "in_work"] as const;

export function parseListFilters(params: Record<string, string | string[] | undefined>): ListFilters {
  const { q, status, paid, deleted } = params;
  return {
    search: typeof q === "string" ? q.trim() || undefined : undefined,
    status: STATUS_FILTERS.find((value) => value === status),
    paid: paid === "paid" || paid === "unpaid" ? paid : undefined,
    deleted: deleted === "1",
  };
}

export function listAddress({ search, status, paid, deleted }: ListFilters): string {
  const query = new URLSearchParams();
  if (search) query.set("q", search);
  if (status) query.set("status", status);
  if (paid) query.set("paid", paid);
  if (deleted) query.set("deleted", "1");
  return query.size ? `/orders?${query}` : "/orders";
}

export function isFiltered(filters: ListFilters): boolean {
  return Boolean(filters.search || filters.status || filters.paid || filters.deleted);
}
