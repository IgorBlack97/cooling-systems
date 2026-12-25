import { AppError } from "../../../shared/errors";
import type { MappedImport, PendingRow, SkippedRow } from "./map-rows";

export type ImportReport = {
  ordersCount: number;
  saleTotalKop: number;
  costTotalKop: number;
  /** What is still owed to the father out of the transferred payouts (due minus given, never below zero). */
  owedToFatherKop: number;
  batchesCount: number;
  /** Batches whose initial quantity was missing in the sheet and was set to the remainder. */
  assumedInitialQuantityCount: number;
  /** Rows the owner left out on purpose, counted and named (AC-39, AC-41). */
  skippedCount: number;
  skipped: SkippedRow[];
  pending: PendingRow[];
};

export type ReconcileField = "ordersCount" | "saleTotalKop" | "costTotalKop" | "owedToFatherKop" | "batchesCount";
/** The totals of the sheet; the batch count is checked only when the owner gives it. */
export type SheetTotals = Pick<ImportReport, Exclude<ReconcileField, "batchesCount">> & { batchesCount?: number };

export function buildReport(mapped: MappedImport): ImportReport {
  return {
    ordersCount: mapped.orders.length,
    saleTotalKop: mapped.orders.reduce((sum, o) => sum + o.saleKop, 0),
    costTotalKop: mapped.orders.reduce((sum, o) => sum + o.costKop, 0),
    owedToFatherKop: mapped.payouts.reduce((sum, p) => sum + Math.max(0, p.dueKop - p.givenKop), 0),
    batchesCount: mapped.batches.length,
    assumedInitialQuantityCount: mapped.batches.filter((b) => b.initialQuantityAssumed).length,
    skippedCount: mapped.skipped.length,
    skipped: mapped.skipped,
    pending: mapped.pending,
  };
}

/** The import does not finish while any row waits for the owner (AC-41). */
export function assertResolved(mapped: MappedImport): void {
  if (mapped.pending.length > 0) {
    throw new AppError(
      "import.unresolved_rows",
      `Перенесення не завершується: ${mapped.pending.length} рядків чекають рішення Власника`,
    );
  }
}

const FIELDS: ReconcileField[] = ["ordersCount", "saleTotalKop", "costTotalKop", "owedToFatherKop", "batchesCount"];

/** Compares the report with the totals of the whole sheet; every difference shows both values (AC-39). */
export function reconcile(report: SheetTotals, expected: SheetTotals) {
  const differences = FIELDS.filter((f) => expected[f] !== undefined && report[f] !== expected[f]).map((field) => ({
    field,
    reported: report[field] as number,
    expected: expected[field] as number,
  }));
  return { matches: differences.length === 0, differences };
}
