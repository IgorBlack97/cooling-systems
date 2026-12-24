import type { Db } from "../../src/shared/db/client";
import { NOW } from "./inventory-fixtures";

export type OrderSeed = {
  id: string;
  number: number;
  sourceId: string;
  tracking?: string | null;
  customer?: string | null;
  saleKop?: number;
  paid?: boolean;
  delivery?: "not_shipped" | "shipped" | "received";
  cancelled?: boolean;
  lossKop?: number | null;
  origin?: "system" | "imported";
  netKop?: number;
  payoutKop?: number;
};

export function seedSourceRow(db: Db, id: string, name = id): void {
  db.$client.prepare("INSERT INTO order_sources VALUES (?, ?, NULL, ?, ?)").run(id, name, NOW, NOW);
}

/** A complete order row with the given facts; money snapshots are the caller's numbers. */
export function seedOrderRow(db: Db, o: OrderSeed): void {
  db.$client
    .prepare(
      `INSERT INTO orders (id, order_number, origin, source_id, customer_name, tracking_number, payment_status, delivery_status,
         cancelled_at, loss_kop, sale_amount_kop, tax_coeff_hundredths, price_per_gram_kop, print_weight_dg, print_cost_kop,
         cost_kop, net_profit_kop, payout_kop, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 93, 0, 0, 0, 0, ?, ?, ?, ?)`,
    )
    .run(
      o.id,
      o.number,
      o.origin ?? "system",
      o.sourceId,
      o.customer ?? null,
      o.tracking ?? null,
      o.paid ? "paid" : "unpaid",
      o.delivery ?? "not_shipped",
      o.cancelled ? NOW : null,
      o.lossKop ?? null,
      o.saleKop ?? 100000,
      o.netKop ?? 0,
      o.payoutKop ?? 0,
      NOW,
      NOW,
    );
}
