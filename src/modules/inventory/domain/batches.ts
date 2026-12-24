import { AppError, validationError } from "../../../shared/errors";

export type Batch = {
  id: string; // UUIDv7: orders batches entered on the same date
  componentId: string;
  purchaseDate: string; // YYYY-MM-DD
  initialQuantity: number;
  unitPriceKop: number;
  consumedBeforeImport: number;
  activeAllocated: number; // sum of allocations that are not released
  everAllocated: boolean; // any allocation row exists, released or not
};

export type BatchChange = {
  initialQuantity?: number;
  unitPriceKop?: number;
  purchaseDate?: string;
  delete?: boolean;
};

export function writtenOff(batch: Batch): number {
  return batch.consumedBeforeImport + batch.activeAllocated;
}

export function remaining(batch: Batch): number {
  return batch.initialQuantity - writtenOff(batch);
}

/** Once anything was written off (even if later returned) price, date and deletion are frozen (AC-58). */
export function isUsed(batch: Batch): boolean {
  return batch.everAllocated || batch.consumedBeforeImport > 0 || batch.activeAllocated > 0;
}

/** Oldest first: purchase date, then id (UUIDv7, so "entered earlier"). Does not mutate. */
export function fifoOrder<T extends Pick<Batch, "id" | "purchaseDate">>(batches: readonly T[]): T[] {
  return [...batches].sort((a, b) =>
    a.purchaseDate === b.purchaseDate ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.purchaseDate < b.purchaseDate ? -1 : 1,
  );
}

function checkQuantity(quantity: number): void {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw validationError("quantity", "Кількість має бути цілим числом більше нуля");
  }
}

function checkUnitPrice(unitPriceKop: number): void {
  if (!Number.isInteger(unitPriceKop) || unitPriceKop < 0) {
    throw validationError("unit_price", "Ціна не може бути від'ємною");
  }
}

export function validateNewBatch(input: { quantity: number; unitPriceKop: number }): void {
  checkQuantity(input.quantity);
  checkUnitPrice(input.unitPriceKop);
}

export function validateBatchChange(batch: Batch, change: BatchChange): void {
  const usedMessage =
    "Партія вже використана в замовленнях: її ціну й дату закупівлі не можна змінити, а саму партію не можна видалити";
  if (change.delete && isUsed(batch)) throw new AppError("batch.used", usedMessage);

  const priceChanged = change.unitPriceKop !== undefined && change.unitPriceKop !== batch.unitPriceKop;
  const dateChanged = change.purchaseDate !== undefined && change.purchaseDate !== batch.purchaseDate;
  if ((priceChanged || dateChanged) && isUsed(batch)) throw new AppError("batch.used", usedMessage);

  if (change.unitPriceKop !== undefined) checkUnitPrice(change.unitPriceKop);
  if (change.initialQuantity !== undefined) {
    checkQuantity(change.initialQuantity);
    if (change.initialQuantity < writtenOff(batch)) {
      throw new AppError(
        "batch.negative_remaining",
        `Залишок партії не може бути від'ємним: з неї вже списано ${writtenOff(batch)} шт.`,
      );
    }
  }
}
