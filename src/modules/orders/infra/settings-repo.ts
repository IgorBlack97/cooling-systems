import { eq } from "drizzle-orm";
import type { Db } from "../../../shared/db/client";
import { settings } from "../../../shared/db/schema";

export type SettingsRecord = typeof settings.$inferSelect;

export function getSettingsRow(db: Db): SettingsRecord {
  const row = db.select().from(settings).where(eq(settings.id, 1)).get();
  if (!row) throw new Error("The settings row is missing: migration 0003 seeds it");
  return row;
}

export function updateSettingsRow(
  db: Db,
  patch: { taxCoeffHundredths: number; pricePerGramKop: number; updatedAt: string },
): void {
  db.update(settings).set(patch).where(eq(settings.id, 1)).run();
}
