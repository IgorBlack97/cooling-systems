import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { getPool } from "@/shared/db";
import type { BatchEvent } from "../domain/history";

// Runs in the transaction of the change itself, so there is never one without the other.
export async function insertBatchEvent(
  connection: PoolConnection,
  batchId: number,
  actor: string | null,
  { kind, quantity, orderId, changes }: Pick<BatchEvent, "kind"> & Partial<BatchEvent>,
): Promise<void> {
  await connection.execute(
    "INSERT INTO batch_events (batch_id, kind, actor, quantity, order_id, changes) VALUES (?, ?, ?, ?, ?, ?)",
    [batchId, kind, actor, quantity ?? null, orderId ?? null, changes?.length ? JSON.stringify(changes) : null],
  );
}

// The newest first.
export async function listBatchEvents(batchId: number): Promise<BatchEvent[]> {
  const [rows] = await getPool().execute<RowDataPacket[]>(
    `SELECT id, kind, actor, quantity, order_id AS orderId, changes, created_at AS createdAt
     FROM batch_events WHERE batch_id = ? ORDER BY id DESC`,
    [batchId],
  );
  return rows.map((row) => ({ ...row, changes: row.changes ?? [] }) as BatchEvent);
}
