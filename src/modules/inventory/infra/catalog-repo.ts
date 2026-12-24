import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "../../../shared/db/client";
import { components, stores } from "../../../shared/db/schema";

export function activeComponentExists(db: Db, id: string): boolean {
  return db.select({ id: components.id }).from(components).where(and(eq(components.id, id), isNull(components.archivedAt))).get() !== undefined;
}

export function activeStoreExists(db: Db, id: string): boolean {
  return db.select({ id: stores.id }).from(stores).where(and(eq(stores.id, id), isNull(stores.archivedAt))).get() !== undefined;
}

export type ComponentRow = { id: string; name: string; lowStockThreshold: number | null; archivedAt: string | null };

export function listComponents(db: Db): ComponentRow[] {
  return db
    .select({ id: components.id, name: components.name, lowStockThreshold: components.lowStockThreshold, archivedAt: components.archivedAt })
    .from(components)
    .all();
}
