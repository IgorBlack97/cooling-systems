import type { Db } from "../../../shared/db/client";
import { AppError } from "../../../shared/errors";
import { createCatalogService, createInventoryService, type OrderAllocationRow } from "../../inventory/app";
import { isPayoutBelowThreshold } from "../domain/money";
import {
  findOrderRow,
  listOrderRows,
  type OrderListRow,
  orderItemRows,
  orderNumbersFor,
  salesTotals,
} from "../infra/orders-repo";

export type OrderSummary = {
  id: string;
  orderNumber: number;
  origin: string;
  sourceId: string;
  sourceName: string;
  customerName: string | null;
  trackingNumber: string | null;
  paymentStatus: string;
  deliveryStatus: string;
  cancelled: boolean;
  saleAmountKop: number;
  netProfitKop: number;
  payoutKop: number;
  /** A new order whose profit is under the 100 UAH deduction, so its payout is 0 (AC-26). */
  payoutBelowThreshold: boolean;
  createdAt: string;
};

export type OrderDetails = OrderListRow & {
  cancelled: boolean;
  items: { componentId: string; name: string; quantity: number }[];
  allocations: OrderAllocationRow[];
};

const toSummary = (r: OrderListRow): OrderSummary => ({
  id: r.id,
  orderNumber: r.orderNumber,
  origin: r.origin,
  sourceId: r.sourceId,
  sourceName: r.sourceName,
  customerName: r.customerName,
  trackingNumber: r.trackingNumber,
  paymentStatus: r.paymentStatus,
  deliveryStatus: r.deliveryStatus,
  cancelled: r.cancelledAt !== null,
  saleAmountKop: r.saleAmountKop,
  netProfitKop: r.netProfitKop,
  payoutKop: r.payoutKop,
  payoutBelowThreshold: r.origin !== "imported" && isPayoutBelowThreshold(r.netProfitKop),
  createdAt: r.createdAt,
});

export type OrdersReadDeps = { db: Db };

export function createOrdersReadService({ db }: OrdersReadDeps) {
  const inventory = createInventoryService({ db });
  const catalog = createCatalogService({ db });

  return {
    /** Imported and new orders alike, newest first. A tracking number narrows it (exact match, may hit several). */
    listOrders(filter: { trackingNumber?: string } = {}): OrderSummary[] {
      const trackingNumber = filter.trackingNumber?.trim();
      return listOrderRows(db, trackingNumber ? { trackingNumber } : {}).map(toSummary);
    },

    getOrder(id: string): OrderDetails {
      const row = findOrderRow(db, id);
      if (!row) throw new AppError("order.not_found", "Замовлення не знайдено");
      const names = new Map(catalog.listComponents({ includeArchived: true }).map((c) => [c.id, c.name]));
      return {
        ...row,
        cancelled: row.cancelledAt !== null,
        items: orderItemRows(db, id).map((i) => ({ componentId: i.componentId, name: names.get(i.componentId) ?? "", quantity: i.quantity })),
        allocations: inventory.getOrderAllocations(id),
      };
    },

    /** Number and customer for the payouts screen; unknown ids are skipped. */
    getOrderSummaries(ids: readonly string[]): { id: string; orderNumber: number; customerName: string | null }[] {
      return orderNumbersFor(db, ids).sort((a, b) => a.orderNumber - b.orderNumber);
    },

    /** What was sold and what of it is paid; cancelled orders count for neither, loss is never included (AC-37). */
    getSalesTotals(): { soldKop: number; paidKop: number } {
      return salesTotals(db);
    },
  };
}
export type OrdersReadService = ReturnType<typeof createOrdersReadService>;
