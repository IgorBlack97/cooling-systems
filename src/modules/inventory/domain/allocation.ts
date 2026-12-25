import { AppError, validationError } from "../../../shared/errors";
import { type Batch, fifoOrder, remaining } from "./batches";

export type AllocationLine = { batchId: string; quantity: number; unitPriceKop: number };
export type AllocationPick = { batchId: string; quantity: number };
export type AllocationPlan = { lines: AllocationLine[]; costKop: number; missing: number };

const sum = (lines: readonly { quantity: number }[]) => lines.reduce((total, l) => total + l.quantity, 0);

function insufficient(missing: number): AppError {
  return new AppError(
    "stock.insufficient",
    `Залишок не може бути від'ємним: на складі бракує ${missing} шт.`,
  );
}

/** Pieces of each batch already taken by manual picks. */
function pickedByBatch(picks: readonly AllocationPick[]): Map<string, number> {
  const taken = new Map<string, number>();
  for (const p of picks) taken.set(p.batchId, (taken.get(p.batchId) ?? 0) + p.quantity);
  return taken;
}

function fillFifo(batches: readonly Batch[], needed: number, taken: Map<string, number>): AllocationLine[] {
  const lines: AllocationLine[] = [];
  let left = needed;
  for (const b of fifoOrder(batches)) {
    if (left <= 0) break;
    const available = remaining(b) - (taken.get(b.id) ?? 0);
    if (available <= 0) continue;
    const quantity = Math.min(available, left);
    lines.push({ batchId: b.id, quantity, unitPriceKop: b.unitPriceKop });
    left -= quantity;
  }
  return lines;
}

/**
 * Plans how `quantity` pieces are taken from batches.
 * Without `picks` (undefined) the oldest batches with stock are used in FIFO order (AC-08, AC-60).
 * With `picks`, even an empty list, the chosen batches are used as they are (AC-11); if they cover less than
 * needed the rest is reported in `missing` and `suggestTopUp` proposes where to take it (AC-12).
 * Throws `stock.insufficient` when the whole stock cannot cover the quantity (AC-10).
 */
export function planAllocation(
  batches: readonly Batch[],
  quantity: number,
  picks?: readonly AllocationPick[],
  componentId?: string,
): AllocationPlan {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw validationError("quantity", "Кількість має бути цілим числом більше нуля");
  }
  const pool = componentId ? batches.filter((b) => b.componentId === componentId) : batches;

  const available = pool.reduce((total, b) => total + Math.max(remaining(b), 0), 0);
  if (available < quantity) throw insufficient(quantity - available);

  if (picks === undefined) {
    const lines = fillFifo(pool, quantity, new Map());
    return { lines, costKop: costOf(lines), missing: 0 };
  }

  // A pick is a whole number of pieces: a fraction would be written to the database as it is.
  if (picks.some((p) => !Number.isInteger(p.quantity) || p.quantity <= 0)) {
    throw validationError("picks", "Кількість із партії має бути цілим числом більше нуля");
  }
  if (sum(picks) > quantity) {
    throw new AppError("allocation.picks_exceed", "Обрана кількість із партій більша за потрібну");
  }
  const lines: AllocationLine[] = [];
  for (const [batchId, picked] of pickedByBatch(picks)) {
    const batch = pool.find((b) => b.id === batchId);
    if (!batch || remaining(batch) < picked) {
      throw new AppError("stock.batch_insufficient", "У вибраній партії немає потрібної кількості");
    }
    lines.push({ batchId, quantity: picked, unitPriceKop: batch.unitPriceKop });
  }
  return { lines, costKop: costOf(lines), missing: quantity - sum(lines) };
}

/** Where to take the `missing` pieces after manual picks: oldest other stock, never exhausted batches. */
export function suggestTopUp(
  batches: readonly Batch[],
  missing: number,
  picks: readonly AllocationPick[] = [],
): AllocationLine[] {
  if (missing <= 0) return [];
  return fillFifo(batches, missing, pickedByBatch(picks));
}

function costOf(lines: readonly AllocationLine[]): number {
  return lines.reduce((total, l) => total + l.quantity * l.unitPriceKop, 0);
}
