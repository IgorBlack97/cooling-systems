import type { ResultSetHeader, RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { getPool } from "@/shared/db";
import type { Batch, BatchData, StockBatch } from "../domain/batch";

const COLUMNS = `id, kind, name, shop, quantity, remaining, correction,
  price_mode AS priceMode, price_amount AS priceAmount, written_off_at AS writtenOffAt`;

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

export async function insertBatch(batch: BatchData): Promise<number> {
  const [result] = await getPool().execute<ResultSetHeader>(
    `INSERT INTO batches (kind, name, shop, quantity, remaining, price_mode, price_amount)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [batch.kind, batch.name, batch.shop, batch.quantity, batch.quantity, batch.priceMode, batch.priceAmount],
  );
  return result.insertId;
}

// Only for a batch nothing was taken from. The stock is written separately.
export async function replaceBatch(connection: PoolConnection, id: number, batch: BatchData): Promise<void> {
  await connection.execute(
    `UPDATE batches SET kind = ?, name = ?, shop = ?, quantity = ?, price_mode = ?, price_amount = ?
     WHERE id = ?`,
    [batch.kind, batch.name, batch.shop, batch.quantity, batch.priceMode, batch.priceAmount, id],
  );
}

// Orders keep the name they copied, so this is safe for a batch with taken units too.
export async function writeName(connection: PoolConnection, id: number, name: string): Promise<void> {
  await connection.execute("UPDATE batches SET name = ? WHERE id = ?", [name, id]);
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

export async function writeStock(
  connection: PoolConnection,
  id: number,
  stock: { remaining: number; correction: number },
): Promise<void> {
  await connection.execute("UPDATE batches SET remaining = ?, correction = ? WHERE id = ?", [
    stock.remaining,
    stock.correction,
    id,
  ]);
}
