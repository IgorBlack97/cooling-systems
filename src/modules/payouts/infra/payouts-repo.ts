import { asc, eq, ne, sql } from "drizzle-orm";
import type { Db } from "../../../shared/db/client";
import { payouts } from "../../../shared/db/schema";

export type PayoutRecord = typeof payouts.$inferSelect;

export function findPayoutByOrder(db: Db, orderId: string): PayoutRecord | undefined {
  return db.select().from(payouts).where(eq(payouts.orderId, orderId)).get();
}

export function insertPayoutRow(db: Db, row: PayoutRecord): void {
  db.insert(payouts).values(row).run();
}

export function updatePayoutRow(
  db: Db,
  orderId: string,
  patch: Partial<Pick<PayoutRecord, "dueKop" | "givenKop" | "lastGivenKop" | "isGiven" | "givenAt">> & { updatedAt: string },
): void {
  db.update(payouts).set(patch).where(eq(payouts.orderId, orderId)).run();
}

/** Payouts in the order they were created (UUIDv7 ids are time-ordered). */
export function listPayoutRows(db: Db): PayoutRecord[] {
  return db.select().from(payouts).orderBy(asc(payouts.id)).all();
}

/** Σ(due − given) over every payout except the given order's. */
export function balanceExcluding(db: Db, orderId: string): number {
  const row = db
    .select({ total: sql<number>`COALESCE(SUM(${payouts.dueKop} - ${payouts.givenKop}), 0)` })
    .from(payouts)
    .where(ne(payouts.orderId, orderId))
    .get();
  return row?.total ?? 0;
}
