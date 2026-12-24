import { count, eq, isNull } from "drizzle-orm";
import type { Db } from "../../../shared/db/client";
import { batches, stores } from "../../../shared/db/schema";

export type StoreRecord = typeof stores.$inferSelect;

export function listStoreRows(db: Db, includeArchived: boolean): StoreRecord[] {
  const query = db.select().from(stores);
  return (includeArchived ? query : query.where(isNull(stores.archivedAt))).all();
}

export function findStoreRow(db: Db, id: string): StoreRecord | undefined {
  return db.select().from(stores).where(eq(stores.id, id)).get();
}

export function insertStoreRow(db: Db, row: StoreRecord): void {
  db.insert(stores).values(row).run();
}

export function updateStoreRow(
  db: Db,
  id: string,
  patch: Partial<Pick<StoreRecord, "name" | "archivedAt">> & { updatedAt: string },
): void {
  db.update(stores).set(patch).where(eq(stores.id, id)).run();
}

export function deleteStoreRow(db: Db, id: string): void {
  db.delete(stores).where(eq(stores.id, id)).run();
}

export function countStoreUsage(db: Db, id: string): number {
  return db.select({ n: count() }).from(batches).where(eq(batches.storeId, id)).get()?.n ?? 0;
}
