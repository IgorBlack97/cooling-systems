import type { RowDataPacket } from "mysql2";
import { getPool } from "@/shared/db";
import type { Settings } from "../domain/settings";

export async function getSettings(): Promise<Settings> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT gram_price AS gramPrice, tax_percent AS taxPercent, owner_fee_per_kit AS ownerFeePerKit
     FROM settings WHERE id = 1`,
  );
  if (rows.length === 0) throw new Error("The settings row is missing, run the migrations");
  return { ...rows[0] } as Settings;
}

export async function updateSettings(settings: Settings): Promise<void> {
  await getPool().execute(
    "UPDATE settings SET gram_price = ?, tax_percent = ?, owner_fee_per_kit = ? WHERE id = 1",
    [settings.gramPrice, settings.taxPercent, settings.ownerFeePerKit],
  );
}
