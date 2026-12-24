import { count, eq, isNull } from "drizzle-orm";
import type { Db } from "../../../shared/db/client";
import { orders, orderSources } from "../../../shared/db/schema";

export type SourceRecord = typeof orderSources.$inferSelect;

export function listSourceRows(db: Db, includeArchived: boolean): SourceRecord[] {
  const query = db.select().from(orderSources);
  return (includeArchived ? query : query.where(isNull(orderSources.archivedAt))).all();
}

export function findSourceRow(db: Db, id: string): SourceRecord | undefined {
  return db.select().from(orderSources).where(eq(orderSources.id, id)).get();
}

export function insertSourceRow(db: Db, row: SourceRecord): void {
  db.insert(orderSources).values(row).run();
}

export function updateSourceRow(
  db: Db,
  id: string,
  patch: Partial<Pick<SourceRecord, "name" | "archivedAt">> & { updatedAt: string },
): void {
  db.update(orderSources).set(patch).where(eq(orderSources.id, id)).run();
}

export function deleteSourceRow(db: Db, id: string): void {
  db.delete(orderSources).where(eq(orderSources.id, id)).run();
}

export function countSourceUsage(db: Db, id: string): number {
  return db.select({ n: count() }).from(orders).where(eq(orders.sourceId, id)).get()?.n ?? 0;
}
