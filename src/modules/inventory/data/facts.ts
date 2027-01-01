import type { RowDataPacket } from "mysql2";
import { getPool } from "@/shared/db";
import type { PartKind } from "@/shared/lib/parts";
import type { PriceMode } from "@/shared/money";

// What the statistics count in the lines that live orders hold and in the purchases.
export type PartFact = {
  orderId: number;
  kind: PartKind;
  priceMode: PriceMode;
  priceAmount: string;
  batchQuantity: number;
  quantity: number;
};

export type BatchFact = {
  kind: PartKind;
  priceMode: PriceMode;
  priceAmount: string;
  quantity: number;
  remaining: number;
  receivedAt: Date | null;
  writtenOffAt: Date | null;
  createdAt: Date;
};

export async function listPartFacts(): Promise<PartFact[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT order_id AS orderId, kind, price_mode AS priceMode, price_amount AS priceAmount,
       batch_quantity AS batchQuantity, quantity
     FROM order_parts WHERE returned_at IS NULL`,
  );
  return rows.map((row) => ({ ...row }) as PartFact);
}

export async function listBatchFacts(): Promise<BatchFact[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT kind, price_mode AS priceMode, price_amount AS priceAmount, quantity, remaining,
       received_at AS receivedAt, written_off_at AS writtenOffAt, created_at AS createdAt
     FROM batches`,
  );
  return rows.map((row) => ({ ...row }) as BatchFact);
}
