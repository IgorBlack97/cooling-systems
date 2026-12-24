import { asc, eq, isNull } from "drizzle-orm";
import type { Db } from "../../../shared/db/client";
import { components, presetItems, presets } from "../../../shared/db/schema";

export type PresetRecord = typeof presets.$inferSelect;
export type PresetLine = { componentId: string; name: string; quantity: number };

export function listPresetRows(db: Db, includeArchived: boolean): PresetRecord[] {
  const query = db.select().from(presets);
  return (includeArchived ? query : query.where(isNull(presets.archivedAt))).all();
}

export function findPresetRow(db: Db, id: string): PresetRecord | undefined {
  return db.select().from(presets).where(eq(presets.id, id)).get();
}

export function insertPresetRow(db: Db, row: PresetRecord): void {
  db.insert(presets).values(row).run();
}

export function updatePresetRow(
  db: Db,
  id: string,
  patch: Partial<Pick<PresetRecord, "name" | "archivedAt">> & { updatedAt: string },
): void {
  db.update(presets).set(patch).where(eq(presets.id, id)).run();
}

/** Items go with the preset (ON DELETE CASCADE). */
export function deletePresetRow(db: Db, id: string): void {
  db.delete(presets).where(eq(presets.id, id)).run();
}

export function replacePresetItems(db: Db, presetId: string, items: { id: string; componentId: string; quantity: number }[]): void {
  db.delete(presetItems).where(eq(presetItems.presetId, presetId)).run();
  for (const item of items) db.insert(presetItems).values({ ...item, presetId }).run();
}

/** Lines in the order they were saved (insertion order of the rows). */
export function presetLines(db: Db, presetId: string): PresetLine[] {
  return db
    .select({ componentId: presetItems.componentId, name: components.name, quantity: presetItems.quantity })
    .from(presetItems)
    .innerJoin(components, eq(components.id, presetItems.componentId))
    .where(eq(presetItems.presetId, presetId))
    .orderBy(asc(presetItems.id))
    .all();
}
