import type { RowDataPacket } from "mysql2";
import { getPool } from "@/shared/db";
import type { Source } from "../domain/order";

// What the statistics count in an order that was not deleted.
export type OrderFact = {
  id: number;
  cancelled: boolean;
  source: Source | null;
  kitCount: number;
  weightGrams: string;
  gramPrice: string;
  salePrice: string;
  extraCost: string;
  cost: string;
  afterTax: string;
  margin: string;
  // The sum in force: the manual one, or else the automatic one.
  contractor: string;
  createdAt: Date;
  paidAt: Date | null;
  // Null while the order is not in this status, and when the change was not recorded.
  shippedAt: Date | null;
  doneAt: Date | null;
};

export async function listOrderFacts(): Promise<OrderFact[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT o.id, o.status = 'cancelled' AS cancelled, o.source, o.kit_count AS kitCount,
       o.weight_grams AS weightGrams, o.gram_price AS gramPrice, o.sale_price AS salePrice, o.extra_cost AS extraCost,
       o.cost_amount AS cost, o.after_tax_amount AS afterTax, o.margin_amount AS margin,
       COALESCE(o.contractor_manual_amount, o.contractor_auto_amount) AS contractor,
       o.created_at AS createdAt, o.paid_at AS paidAt,
       IF(o.status IN ('shipped', 'done'), e.shippedAt, NULL) AS shippedAt,
       IF(o.status = 'done', e.doneAt, NULL) AS doneAt
     FROM orders o
     LEFT JOIN (
       SELECT order_id,
         MAX(IF(changes->>'$[0].to' = 'shipped', created_at, NULL)) AS shippedAt,
         MAX(IF(changes->>'$[0].to' = 'done', created_at, NULL)) AS doneAt
       FROM order_events WHERE kind = 'status' GROUP BY order_id
     ) e ON e.order_id = o.id
     WHERE o.deleted_at IS NULL
     ORDER BY o.id`,
  );
  return rows.map((row) => ({ ...row, cancelled: Boolean(row.cancelled) }) as OrderFact);
}
