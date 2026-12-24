import { and, asc, eq, isNull } from "drizzle-orm";
import type { Db } from "../../../shared/db/client";
import { allocations, batches, components } from "../../../shared/db/schema";

export function insertAllocation(
  db: Db,
  row: { id: string; orderId: string; batchId: string; quantity: number; unitPriceKop: number; createdAt: string },
): void {
  db.insert(allocations).values({ ...row, releasedAt: null }).run();
}

/** Marks the order's active allocations as released (rows are kept) and returns what was freed. */
export function releaseActive(db: Db, orderId: string, releasedAt: string): { batchId: string; quantity: number }[] {
  const active = and(eq(allocations.orderId, orderId), isNull(allocations.releasedAt));
  const freed = db.select({ batchId: allocations.batchId, quantity: allocations.quantity }).from(allocations).where(active).all();
  if (freed.length > 0) db.update(allocations).set({ releasedAt }).where(active).run();
  return freed;
}

export type OrderAllocationRow = {
  id: string;
  batchId: string;
  componentId: string;
  componentName: string;
  quantity: number;
  unitPriceKop: number;
  released: boolean;
};

/** Every allocation of an order, released ones included, in the order they were made. */
export function allocationsOfOrder(db: Db, orderId: string): OrderAllocationRow[] {
  return db
    .select({
      id: allocations.id,
      batchId: allocations.batchId,
      componentId: batches.componentId,
      componentName: components.name,
      quantity: allocations.quantity,
      unitPriceKop: allocations.unitPriceKop,
      releasedAt: allocations.releasedAt,
    })
    .from(allocations)
    .innerJoin(batches, eq(batches.id, allocations.batchId))
    .innerJoin(components, eq(components.id, batches.componentId))
    .where(eq(allocations.orderId, orderId))
    .orderBy(asc(allocations.id))
    .all()
    .map(({ releasedAt, ...rest }) => ({ ...rest, released: releasedAt !== null }));
}
