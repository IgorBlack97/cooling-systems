import type { RowDataPacket } from "mysql2";
import { getPool } from "@/shared/db";
import type { OrderStatus } from "../domain/order";

// What a notification card shows, plus what tells whether it has changed.
export type CardOrder = {
  id: number;
  status: OrderStatus;
  ttn: string;
  kitName: string | null;
  paidAt: Date | null;
  deletedAt: Date | null;
  updatedAt: Date;
};

// Deleted orders are listed too: their cards have to say so.
export async function listCardOrders(): Promise<CardOrder[]> {
  const [rows] = await getPool().execute<RowDataPacket[]>(
    `SELECT id, status, ttn, kit_name AS kitName, paid_at AS paidAt, deleted_at AS deletedAt, updated_at AS updatedAt
     FROM orders ORDER BY id`,
  );
  return rows as CardOrder[];
}
