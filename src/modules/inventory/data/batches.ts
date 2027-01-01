import type { ResultSetHeader, RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { getPool } from "@/shared/db";
import type { Batch, BatchData, StockBatch } from "../domain/batch";

const COLUMNS = `id, kind, name, shop, tracking_numbers AS trackingNumbers, quantity, remaining, correction,
  price_mode AS priceMode, price_amount AS priceAmount,
  received_at AS receivedAt, written_off_at AS writtenOffAt`;

export async function listBatches(): Promise<StockBatch[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT ${COLUMNS},
       (SELECT COALESCE(SUM(p.quantity), 0) FROM order_parts p
        WHERE p.batch_id = batches.id AND p.returned_at IS NULL) AS taken
     FROM batches ORDER BY created_at DESC, id DESC`,
  );
  return rows.map((row) => ({ ...row, taken: Number(row.taken) }) as StockBatch);
}

export async function lockBatch(connection: PoolConnection, id: number): Promise<Batch | null> {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT ${COLUMNS} FROM batches WHERE id = ? FOR UPDATE`,
    [id],
  );
  return rows.length ? ({ ...rows[0] } as Batch) : null;
}

// Units held by live orders. Call it only while the batch row is locked.
export async function takenQuantity(connection: PoolConnection, batchId: number): Promise<number> {
  const [rows] = await connection.execute<RowDataPacket[]>(
    "SELECT COALESCE(SUM(quantity), 0) AS taken FROM order_parts WHERE batch_id = ? AND returned_at IS NULL",
    [batchId],
  );
  return Number(rows[0].taken);
}

export async function insertBatch(connection: PoolConnection, batch: BatchData): Promise<number> {
  const [result] = await connection.execute<ResultSetHeader>(
    `INSERT INTO batches (kind, name, shop, tracking_numbers, quantity, remaining, price_mode, price_amount, received_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, IF(?, UTC_TIMESTAMP(), NULL))`,
    [
      batch.kind,
      batch.name,
      batch.shop,
      JSON.stringify(batch.trackingNumbers ?? []),
      batch.quantity,
      batch.quantity,
      batch.priceMode,
      batch.priceAmount,
      batch.received ?? true,
    ],
  );
  return result.insertId;
}

export async function replaceBatch(connection: PoolConnection, batch: Batch): Promise<void> {
  await connection.execute(
    `UPDATE batches SET kind = ?, name = ?, shop = ?, tracking_numbers = ?, quantity = ?, remaining = ?, correction = ?,
       price_mode = ?, price_amount = ?, received_at = ?
     WHERE id = ?`,
    [
      batch.kind,
      batch.name,
      batch.shop,
      JSON.stringify(batch.trackingNumbers),
      batch.quantity,
      batch.remaining,
      batch.correction,
      batch.priceMode,
      batch.priceAmount,
      batch.receivedAt,
      batch.id,
    ],
  );
}

export async function writeOff(connection: PoolConnection, id: number, writtenOff: boolean): Promise<void> {
  await connection.execute(
    "UPDATE batches SET written_off_at = IF(?, COALESCE(written_off_at, UTC_TIMESTAMP()), NULL) WHERE id = ?",
    [writtenOff, id],
  );
}

export async function removeBatch(connection: PoolConnection, id: number): Promise<void> {
  await connection.execute("DELETE FROM batches WHERE id = ?", [id]);
}
