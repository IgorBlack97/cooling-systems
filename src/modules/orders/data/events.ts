import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { getPool } from "@/shared/db";
import type { Change, OrderEvent, OrderEventKind } from "../domain/history";

// Runs in the transaction of the change itself, so there is never one without the other.
export async function insertEvent(
  connection: PoolConnection,
  orderId: number,
  actor: string | null,
  { kind, changes }: { kind: OrderEventKind; changes: Change[] },
): Promise<void> {
  await connection.execute("INSERT INTO order_events (order_id, kind, actor, changes) VALUES (?, ?, ?, ?)", [
    orderId,
    kind,
    actor,
    changes.length ? JSON.stringify(changes) : null,
  ]);
}

// The newest first.
export async function listEvents(orderId: number): Promise<OrderEvent[]> {
  const [rows] = await getPool().execute<RowDataPacket[]>(
    `SELECT id, kind, actor, changes, created_at AS createdAt
     FROM order_events WHERE order_id = ? ORDER BY id DESC`,
    [orderId],
  );
  return rows.map((row) => ({ ...row, changes: row.changes ?? [] }) as OrderEvent);
}
