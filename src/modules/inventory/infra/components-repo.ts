import { and, count, eq, isNull } from "drizzle-orm";
import type { Db } from "../../../shared/db/client";
import { batches, components, presetItems, presets } from "../../../shared/db/schema";

export type ComponentRecord = typeof components.$inferSelect;

export function listComponentRows(db: Db, includeArchived: boolean): ComponentRecord[] {
  const query = db.select().from(components);
  return (includeArchived ? query : query.where(isNull(components.archivedAt))).all();
}

export function findComponentRow(db: Db, id: string): ComponentRecord | undefined {
  return db.select().from(components).where(eq(components.id, id)).get();
}

export function insertComponentRow(db: Db, row: ComponentRecord): void {
  db.insert(components).values(row).run();
}

export function updateComponentRow(
  db: Db,
  id: string,
  patch: Partial<Pick<ComponentRecord, "name" | "lowStockThreshold" | "archivedAt">> & { updatedAt: string },
): void {
  db.update(components).set(patch).where(eq(components.id, id)).run();
}

export function deleteComponentRow(db: Db, id: string): void {
  db.delete(components).where(eq(components.id, id)).run();
}

/** Places that keep a component in history: its batches and any preset line (archived presets too). */
export function countComponentUsage(db: Db, id: string): number {
  const inBatches = db.select({ n: count() }).from(batches).where(eq(batches.componentId, id)).get()?.n ?? 0;
  const inPresets = db.select({ n: count() }).from(presetItems).where(eq(presetItems.componentId, id)).get()?.n ?? 0;
  return inBatches + inPresets;
}

export function countActivePresetsWith(db: Db, componentId: string): number {
  return (
    db
      .select({ n: count() })
      .from(presetItems)
      .innerJoin(presets, eq(presets.id, presetItems.presetId))
      .where(and(eq(presetItems.componentId, componentId), isNull(presets.archivedAt)))
      .get()?.n ?? 0
  );
}
