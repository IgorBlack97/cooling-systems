import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "../../../shared/db/client";
import { allocations } from "../../../shared/db/schema";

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
