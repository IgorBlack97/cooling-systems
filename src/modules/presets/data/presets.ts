import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { getPool } from "@/shared/db";
import type { Preset, PresetData } from "../domain/preset";

export async function listPresets(): Promise<Preset[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT id, name, weight_grams AS weightGrams, cooler_count, control_board_count,
       power_supply_count, accessory_count
     FROM order_presets ORDER BY id`,
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    weightGrams: row.weightGrams,
    counts: {
      cooler: row.cooler_count,
      control_board: row.control_board_count,
      power_supply: row.power_supply_count,
      accessory: row.accessory_count,
    },
  }));
}

function columns({ name, weightGrams, counts }: PresetData) {
  return [name, weightGrams, counts.cooler, counts.control_board, counts.power_supply, counts.accessory];
}

export async function insertPreset(preset: PresetData): Promise<void> {
  await getPool().execute(
    `INSERT INTO order_presets
       (name, weight_grams, cooler_count, control_board_count, power_supply_count, accessory_count)
     VALUES (?, ?, ?, ?, ?, ?)`,
    columns(preset),
  );
}

// False when the preset is already gone.
export async function replacePreset(id: number, preset: PresetData): Promise<boolean> {
  const [result] = await getPool().execute<ResultSetHeader>(
    `UPDATE order_presets SET name = ?, weight_grams = ?, cooler_count = ?, control_board_count = ?,
       power_supply_count = ?, accessory_count = ?
     WHERE id = ?`,
    [...columns(preset), id],
  );
  return result.affectedRows > 0;
}

export async function removePreset(id: number): Promise<void> {
  await getPool().execute("DELETE FROM order_presets WHERE id = ?", [id]);
}
