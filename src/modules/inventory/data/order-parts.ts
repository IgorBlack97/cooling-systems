import type { RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { getPool } from "@/shared/db";
import { type Batch, batchPlace } from "../domain/batch";
import type { OrderPart, PartRequest, Shortage } from "../domain/order-part";
import { lockBatch } from "./batches";
import { insertBatchEvent } from "./events";

// Every function here runs inside the caller's transaction, after the order row is locked.

const COLUMNS = `batch_id AS batchId, kind, name, shop, price_mode AS priceMode,
  price_amount AS priceAmount, batch_quantity AS batchQuantity, quantity`;

// All lines of the order, including the returned ones of a cancelled or deleted order.
export async function getOrderParts(orderId: number, connection?: PoolConnection): Promise<OrderPart[]> {
  const [rows] = await (connection ?? getPool()).query<RowDataPacket[]>(
    `SELECT ${COLUMNS} FROM order_parts WHERE order_id = ? ORDER BY kind, batch_id`,
    [orderId],
  );
  return rows.map((row) => ({ ...row }) as OrderPart);
}

async function heldQuantities(connection: PoolConnection, orderId: number): Promise<Map<number, number>> {
  const [rows] = await connection.execute<RowDataPacket[]>(
    "SELECT batch_id AS batchId, quantity FROM order_parts WHERE order_id = ? AND returned_at IS NULL",
    [orderId],
  );
  return new Map(rows.map((row) => [row.batchId, row.quantity]));
}

// Locks are always taken in ascending id order, so two orders cannot deadlock.
async function lockBatches(connection: PoolConnection, ids: Iterable<number>) {
  const batches = new Map<number, Batch | null>();
  for (const id of [...new Set(ids)].sort((a, b) => a - b)) {
    batches.set(id, await lockBatch(connection, id));
  }
  return batches;
}

// Relative, so a manual stock correction is never overwritten. A negative `taken` gives units back.
async function moveStock(
  connection: PoolConnection,
  { batchId, orderId, taken, actor }: { batchId: number; orderId: number; taken: number; actor: string | null },
) {
  await connection.execute("UPDATE batches SET remaining = remaining - ? WHERE id = ?", [taken, batchId]);
  await insertBatchEvent(connection, batchId, actor, {
    kind: taken > 0 ? "taken" : "returned",
    quantity: Math.abs(taken),
    orderId,
  });
}

// Makes the order hold exactly `parts`. Changes nothing when any batch is short.
export async function setOrderParts(
  connection: PoolConnection,
  orderId: number,
  parts: PartRequest[],
  actor: string | null,
): Promise<{ ok: true; parts: OrderPart[] } | { ok: false; shortages: Shortage[] }> {
  const held = await heldQuantities(connection, orderId);
  const wanted = new Map(parts.map((part) => [part.batchId, part.quantity]));
  const batches = await lockBatches(connection, [...held.keys(), ...wanted.keys()]);

  const shortages: Shortage[] = [];
  for (const [batchId, batch] of batches) {
    const free = batch && batchPlace(batch) === "stock" ? batch.remaining : 0;
    const available = free + (held.get(batchId) ?? 0);
    const quantity = wanted.get(batchId) ?? 0;
    // Keeping what the order already holds is always allowed.
    if (quantity > (held.get(batchId) ?? 0) && (!batch || quantity > available)) {
      shortages.push({ batchId, available });
    }
  }
  if (shortages.length) return { ok: false, shortages };

  for (const [batchId, batch] of batches) {
    const before = held.get(batchId) ?? 0;
    const after = wanted.get(batchId) ?? 0;
    if (after === before) continue;

    if (after === 0) {
      await connection.execute("DELETE FROM order_parts WHERE order_id = ? AND batch_id = ?", [orderId, batchId]);
    } else if (before > 0) {
      await connection.execute("UPDATE order_parts SET quantity = ? WHERE order_id = ? AND batch_id = ?", [
        after,
        orderId,
        batchId,
      ]);
    } else {
      const { kind, name, shop, priceMode, priceAmount, quantity } = batch!;
      await connection.execute(
        `INSERT INTO order_parts
           (order_id, batch_id, kind, name, shop, price_mode, price_amount, batch_quantity, quantity)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [orderId, batchId, kind, name, shop, priceMode, priceAmount, quantity, after],
      );
    }
    await moveStock(connection, { batchId, orderId, taken: after - before, actor });
  }
  return { ok: true, parts: await getOrderParts(orderId, connection) };
}

// Gives the units back and keeps the lines, so the order can still be viewed.
export async function returnOrderParts(
  connection: PoolConnection,
  orderId: number,
  actor: string | null,
): Promise<void> {
  const held = await heldQuantities(connection, orderId);
  await lockBatches(connection, held.keys());

  for (const [batchId, quantity] of held) {
    await moveStock(connection, { batchId, orderId, taken: -quantity, actor });
  }
  await connection.execute(
    "UPDATE order_parts SET returned_at = UTC_TIMESTAMP() WHERE order_id = ? AND returned_at IS NULL",
    [orderId],
  );
}
