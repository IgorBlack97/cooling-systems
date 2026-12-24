import { expect } from "vitest";
import type { Db } from "../../src/shared/db/client";

export const NOW = "2026-12-24T00:00:00.000Z";

export function seedComponent(db: Db, id: string, name = id): void {
  db.$client.prepare("INSERT INTO components VALUES (?, ?, NULL, NULL, ?, ?)").run(id, name, NOW, NOW);
}

export function seedStore(db: Db, id: string, name = id): void {
  db.$client.prepare("INSERT INTO stores VALUES (?, ?, NULL, ?, ?)").run(id, name, NOW, NOW);
}

export function seedSource(db: Db, id = "src1"): void {
  db.$client.prepare("INSERT OR IGNORE INTO order_sources VALUES (?, ?, NULL, ?, ?)").run(id, id, NOW, NOW);
}

/** Minimal order row so allocations can reference it (FK is enforced). */
export function seedOrder(db: Db, id: string, orderNumber: number): void {
  seedSource(db, "src-fixture");
  db.$client
    .prepare(
      `INSERT INTO orders (id, order_number, source_id, sale_amount_kop, tax_coeff_hundredths, price_per_gram_kop,
         print_weight_dg, print_cost_kop, cost_kop, net_profit_kop, payout_kop, created_at, updated_at)
       VALUES (?, ?, 'src-fixture', 0, 93, 0, 0, 0, 0, 0, 0, ?, ?)`,
    )
    .run(id, orderNumber, NOW, NOW);
}

/** Invariant (CONTEXT.md): purchased = consumed before import + active allocations + remaining, remaining >= 0. */
export function assertBatchInvariant(db: Db): void {
  const rows = db.$client
    .prepare(
      `SELECT b.id, b.initial_quantity AS initial, b.consumed_before_import AS imported,
              COALESCE(SUM(CASE WHEN a.released_at IS NULL THEN a.quantity END), 0) AS active
       FROM batches b LEFT JOIN allocations a ON a.batch_id = b.id GROUP BY b.id`,
    )
    .all() as { id: string; initial: number; imported: number; active: number }[];
  for (const r of rows) {
    const remaining = r.initial - r.imported - r.active;
    expect(remaining, `batch ${r.id} remaining`).toBeGreaterThanOrEqual(0);
    expect(r.imported + r.active + remaining, `batch ${r.id} sum`).toBe(r.initial);
  }
}
