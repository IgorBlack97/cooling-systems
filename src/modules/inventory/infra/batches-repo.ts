import { eq, sql } from "drizzle-orm";
import type { Db } from "../../../shared/db/client";
import { batches } from "../../../shared/db/schema";
import type { Batch } from "../domain/batches";

export type BatchRecord = Batch & { storeId: string | null };

type Row = Omit<BatchRecord, "everAllocated"> & { allocationCount: number };

/** Batches with their allocation totals; remaining is always derived from these rows (ADR-0004). */
export function loadBatches(db: Db, filter: { componentId?: string; id?: string; ignoreOrderId?: string } = {}): BatchRecord[] {
  const where = filter.id
    ? sql`WHERE b.id = ${filter.id}`
    : filter.componentId
      ? sql`WHERE b.component_id = ${filter.componentId}`
      : sql``;
  // A preview of an edit counts the order's own pieces as back on the shelf; nothing is released in the database.
  const ignored = filter.ignoreOrderId ?? null;
  const rows = db.all<Row>(sql`
    SELECT b.id AS id, b.component_id AS componentId, b.store_id AS storeId, b.purchase_date AS purchaseDate,
           b.initial_quantity AS initialQuantity, b.unit_price_kop AS unitPriceKop,
           b.consumed_before_import AS consumedBeforeImport,
           COALESCE(SUM(CASE WHEN a.released_at IS NULL AND (${ignored} IS NULL OR a.order_id <> ${ignored}) THEN a.quantity END), 0) AS activeAllocated,
           COUNT(a.id) AS allocationCount
    FROM batches b LEFT JOIN allocations a ON a.batch_id = b.id
    ${where}
    GROUP BY b.id`);
  return rows.map(({ allocationCount, ...rest }) => ({ ...rest, everAllocated: allocationCount > 0 }));
}

export function findBatch(db: Db, id: string): BatchRecord | undefined {
  return loadBatches(db, { id })[0];
}

export function insertBatch(
  db: Db,
  row: {
    id: string;
    componentId: string;
    storeId: string;
    purchaseDate: string;
    initialQuantity: number;
    unitPriceKop: number;
    createdAt: string;
  },
): void {
  db.insert(batches)
    .values({ ...row, consumedBeforeImport: 0, updatedAt: row.createdAt })
    .run();
}

export function updateBatchRow(
  db: Db,
  id: string,
  patch: { initialQuantity?: number; unitPriceKop?: number; purchaseDate?: string; storeId?: string; updatedAt: string },
): void {
  db.update(batches).set(patch).where(eq(batches.id, id)).run();
}

export function deleteBatchRow(db: Db, id: string): void {
  db.delete(batches).where(eq(batches.id, id)).run();
}

/** Imported batches may have no store and may already be partly consumed (ADR-0004, TBD-1). */
export function insertImportedBatch(
  db: Db,
  row: {
    id: string;
    componentId: string;
    storeId: string | null;
    purchaseDate: string;
    initialQuantity: number;
    consumedBeforeImport: number;
    unitPriceKop: number;
    createdAt: string;
  },
): void {
  db.insert(batches)
    .values({ ...row, updatedAt: row.createdAt })
    .run();
}
