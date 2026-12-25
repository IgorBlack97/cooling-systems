import { type UnitOfWork, uowDb } from "../../../shared/db/unit-of-work";
import { uuidv7 } from "../../../shared/ids";
import { insertPayoutRow } from "../infra/payouts-repo";

export type ImportPayoutRow = { orderId: string; dueKop: number; givenKop: number; isGiven: boolean };

/** Writes transferred payouts as they were: the amounts are not derived from anything (ADR-0006). */
export function importPayoutRows(uow: UnitOfWork, rows: readonly ImportPayoutRow[], stamp: string): void {
  const tx = uowDb(uow);
  for (const row of rows) {
    insertPayoutRow(tx, {
      id: uuidv7(),
      orderId: row.orderId,
      dueKop: row.dueKop,
      givenKop: row.givenKop,
      lastGivenKop: row.isGiven ? row.givenKop : 0, // a transferred «given» row can still be undone (AC-70)
      isGiven: row.isGiven ? 1 : 0,
      givenAt: row.isGiven ? stamp : null,
      createdAt: stamp,
      updatedAt: stamp,
    });
  }
}
