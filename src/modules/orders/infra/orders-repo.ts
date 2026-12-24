import { and, desc, eq, inArray, isNull, max, sql } from "drizzle-orm";
import type { Db } from "../../../shared/db/client";
import { orderItems, orders, orderSources } from "../../../shared/db/schema";

export type OrderRecord = typeof orders.$inferSelect;
export type OrderListRow = OrderRecord & { sourceName: string };

const withSource = (db: Db) =>
  db.select({ order: orders, sourceName: orderSources.name }).from(orders).innerJoin(orderSources, eq(orderSources.id, orders.sourceId));

/** Newest first; an exact tracking number narrows the list (not unique, AC-23). */
export function listOrderRows(db: Db, filter: { trackingNumber?: string } = {}): OrderListRow[] {
  const query = withSource(db);
  const rows = (filter.trackingNumber ? query.where(eq(orders.trackingNumber, filter.trackingNumber)) : query)
    .orderBy(desc(orders.orderNumber))
    .all();
  return rows.map((r) => ({ ...r.order, sourceName: r.sourceName }));
}

export function findOrderRow(db: Db, id: string): OrderListRow | undefined {
  const row = withSource(db).where(eq(orders.id, id)).get();
  return row ? { ...row.order, sourceName: row.sourceName } : undefined;
}

export function orderItemRows(db: Db, orderId: string): { componentId: string; quantity: number }[] {
  return db
    .select({ componentId: orderItems.componentId, quantity: orderItems.quantity })
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId))
    .orderBy(orderItems.id)
    .all();
}

export function orderNumbersFor(db: Db, ids: readonly string[]) {
  if (ids.length === 0) return [];
  return db
    .select({ id: orders.id, orderNumber: orders.orderNumber, customerName: orders.customerName })
    .from(orders)
    .where(inArray(orders.id, [...ids]))
    .all();
}

export function salesTotals(db: Db): { soldKop: number; paidKop: number } {
  const live = isNull(orders.cancelledAt);
  const row = db
    .select({
      soldKop: sql<number>`COALESCE(SUM(${orders.saleAmountKop}), 0)`,
      paidKop: sql<number>`COALESCE(SUM(CASE WHEN ${orders.paymentStatus} = 'paid' THEN ${orders.saleAmountKop} END), 0)`,
    })
    .from(orders)
    .where(and(live))
    .get();
  return { soldKop: row?.soldKop ?? 0, paidKop: row?.paidKop ?? 0 };
}

/** Largest order number ever issued (cancelled and imported orders included); 0 when there are none. */
export function maxOrderNumber(db: Db): number {
  return db.select({ n: max(orders.orderNumber) }).from(orders).get()?.n ?? 0;
}

export function insertOrderRow(db: Db, row: OrderRecord): void {
  db.insert(orders).values(row).run();
}

export function insertOrderItemRows(
  db: Db,
  orderId: string,
  rows: { id: string; componentId: string; quantity: number }[],
): void {
  for (const row of rows) db.insert(orderItems).values({ ...row, orderId }).run();
}

export type OrderPatchRow = Partial<
  Pick<
    OrderRecord,
    | "sourceId"
    | "customerName"
    | "trackingNumber"
    | "saleAmountKop"
    | "taxExempt"
    | "printWeightDg"
    | "printCostKop"
    | "costKop"
    | "netProfitKop"
    | "payoutKop"
    | "paymentStatus"
    | "deliveryStatus"
    | "cancelledAt"
    | "lossKop"
  >
> & { updatedAt: string };

export function updateOrderRow(db: Db, id: string, patch: OrderPatchRow): void {
  db.update(orders).set(patch).where(eq(orders.id, id)).run();
}

/** The kit copy is rewritten as a whole when the composition changes. */
export function deleteOrderItemRows(db: Db, orderId: string): void {
  db.delete(orderItems).where(eq(orderItems.orderId, orderId)).run();
}
