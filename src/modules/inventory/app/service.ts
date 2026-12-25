import type { Db } from "../../../shared/db/client";
import { type ImportBatchRow, importBatchRows } from "./import-batches";
import { runInTransaction, type UnitOfWork, uowDb } from "../../../shared/db/unit-of-work";
import { AppError, validationError } from "../../../shared/errors";
import { uuidv7 } from "../../../shared/ids";
import { type AllocationLine, type AllocationPick, planAllocation, suggestTopUp } from "../domain/allocation";
import { type BatchChange, fifoOrder, isUsed, remaining, validateBatchChange, validateNewBatch, writtenOff } from "../domain/batches";
import { allocationsOfOrder, insertAllocation, type OrderAllocationRow, releaseActive } from "../infra/allocations-repo";
import { type BatchRecord, deleteBatchRow, findBatch, insertBatch, loadBatches, updateBatchRow } from "../infra/batches-repo";
import { activeComponentExists, activeStoreExists, listComponents } from "../infra/catalog-repo";

export type AddBatchInput = {
  componentId: string;
  storeId: string;
  purchaseDate?: string;
  quantity: number;
  unitPriceKop: number;
};
export type UpdateBatchInput = { initialQuantity?: number; unitPriceKop?: number; purchaseDate?: string; storeId?: string };
export type { OrderAllocationRow };
export type AllocationItem = { componentId: string; quantity: number; picks?: AllocationPick[] };
export type PlacedLine = AllocationLine & { componentId: string };

export type StockBatch = {
  id: string;
  storeId: string | null;
  purchaseDate: string;
  initialQuantity: number;
  unitPriceKop: number;
  remaining: number;
  writtenOff: number;
  used: boolean;
};
export type ComponentStock = {
  componentId: string;
  name: string;
  lowStockThreshold: number | null;
  archived: boolean;
  remaining: number;
  purchasedKop: number;
  batches: StockBatch[]; // FIFO order, exhausted batches included
};
export type StockOverview = { components: ComponentStock[]; totalPurchasedKop: number };
export type AllocationSuggestion = { lines: AllocationLine[]; costKop: number; missing: number; topUp: AllocationLine[] };

const KYIV_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv", year: "numeric", month: "2-digit", day: "2-digit" });

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

export type InventoryDeps = { db: Db; now?: () => Date };

export function createInventoryService({ db, now = () => new Date() }: InventoryDeps) {
  const checkStore = (storeId: unknown) => {
    if (typeof storeId !== "string" || !activeStoreExists(db, storeId)) {
      throw validationError("store", "Оберіть магазин закупівлі");
    }
  };
  const checkDate = (value: string) => {
    if (!isIsoDate(value)) throw validationError("purchase_date", "Вкажіть дату закупівлі у форматі РРРР-ММ-ДД");
  };

  function toStockBatch(b: BatchRecord): StockBatch {
    return {
      id: b.id,
      storeId: b.storeId,
      purchaseDate: b.purchaseDate,
      initialQuantity: b.initialQuantity,
      unitPriceKop: b.unitPriceKop,
      remaining: remaining(b),
      writtenOff: writtenOff(b),
      used: isUsed(b),
    };
  }

  function allocateIn(tx: Db, orderId: string, items: readonly AllocationItem[]): { lines: PlacedLine[]; costKop: number } {
    const lines: PlacedLine[] = [];
    const stamp = now().toISOString();
    for (const item of items) {
      const pool = loadBatches(tx, { componentId: item.componentId });
      const plan = planAllocation(pool, item.quantity, item.picks, item.componentId);
      if (plan.missing > 0) {
        throw new AppError(
          "stock.insufficient",
          `Обраних партій не вистачає: бракує ${plan.missing} шт. Додайте їх з іншої партії із залишком`,
        );
      }
      for (const line of plan.lines) {
        insertAllocation(tx, { id: uuidv7(), orderId, batchId: line.batchId, quantity: line.quantity, unitPriceKop: line.unitPriceKop, createdAt: stamp });
        lines.push({ ...line, componentId: item.componentId });
      }
    }
    return { lines, costKop: lines.reduce((sum, l) => sum + l.quantity * l.unitPriceKop, 0) };
  }

  return {
    addBatch(input: AddBatchInput): { batchId: string } {
      validateNewBatch({ quantity: input.quantity, unitPriceKop: input.unitPriceKop });
      if (!activeComponentExists(db, input.componentId)) throw validationError("component", "Оберіть компонент");
      checkStore(input.storeId);
      const purchaseDate = input.purchaseDate ?? KYIV_DATE.format(now());
      checkDate(purchaseDate);
      const id = uuidv7();
      insertBatch(db, {
        id,
        componentId: input.componentId,
        storeId: input.storeId,
        purchaseDate,
        initialQuantity: input.quantity,
        unitPriceKop: input.unitPriceKop,
        createdAt: now().toISOString(),
      });
      return { batchId: id };
    },

    updateBatch(batchId: string, changes: UpdateBatchInput): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const batch = findBatch(tx, batchId);
        if (!batch) throw new AppError("batch.not_found", "Партію не знайдено");
        const change: BatchChange = {
          initialQuantity: changes.initialQuantity,
          unitPriceKop: changes.unitPriceKop,
          purchaseDate: changes.purchaseDate,
        };
        validateBatchChange(batch, change);
        if (changes.purchaseDate !== undefined) checkDate(changes.purchaseDate);
        // The store of the batch stays valid even if it was archived afterwards (AC-64); only a move is checked.
        if (changes.storeId !== undefined && changes.storeId !== batch.storeId) checkStore(changes.storeId);
        updateBatchRow(tx, batchId, { ...changes, updatedAt: now().toISOString() });
      });
    },

    deleteBatch(batchId: string): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const batch = findBatch(tx, batchId);
        if (!batch) throw new AppError("batch.not_found", "Партію не знайдено");
        validateBatchChange(batch, { delete: true });
        deleteBatchRow(tx, batchId);
      });
    },

    getStock(): StockOverview {
      const all = loadBatches(db);
      const result: ComponentStock[] = listComponents(db)
        .map((c) => {
          const mine = fifoOrder(all.filter((b) => b.componentId === c.id));
          return {
            componentId: c.id,
            name: c.name,
            lowStockThreshold: c.lowStockThreshold,
            archived: c.archivedAt !== null,
            remaining: mine.reduce((sum, b) => sum + remaining(b), 0),
            purchasedKop: mine.reduce((sum, b) => sum + b.initialQuantity * b.unitPriceKop, 0),
            batches: mine.map(toStockBatch),
          };
        })
        .filter((c) => !c.archived || c.batches.length > 0)
        .sort((a, b) => a.name.localeCompare(b.name, "uk"));
      return { components: result, totalPurchasedKop: result.reduce((sum, c) => sum + c.purchasedKop, 0) };
    },

    /**
     * Read-only proposal; `topUp` says where to take what manual picks leave missing (AC-12).
     * `ignoreOrderId`: the order being edited, whose own pieces count as back in their batches (AC-68).
     */
    suggestAllocation(componentId: string, quantity: number, picks: AllocationPick[] = [], options: { ignoreOrderId?: string } = {}): AllocationSuggestion {
      const pool = loadBatches(db, { componentId, ignoreOrderId: options.ignoreOrderId });
      const plan = planAllocation(pool, quantity, picks, componentId);
      return { ...plan, topUp: suggestTopUp(pool, plan.missing, picks) };
    },

    /** Inside the caller's transaction only (ADR-0008). */
    allocate(uow: UnitOfWork, orderId: string, items: readonly AllocationItem[]): { lines: PlacedLine[]; costKop: number } {
      return allocateIn(uowDb(uow), orderId, items);
    },

    /** What an order took from stock (released lines included); read-only, for order cards. */
    getOrderAllocations(orderId: string): OrderAllocationRow[] {
      return allocationsOfOrder(db, orderId);
    },

    /** Marks the order's allocations released; repeated calls change nothing. */
    /** One-time import: batches as written in the sheet, inside the caller's transaction. */
    importBatches(uow: UnitOfWork, rows: readonly ImportBatchRow[]) {
      return importBatchRows(uow, rows, now().toISOString());
    },

    releaseAllocations(uow: UnitOfWork, orderId: string): { batchId: string; quantity: number }[] {
      return releaseActive(uowDb(uow), orderId, now().toISOString());
    },
  };
}

export type InventoryService = ReturnType<typeof createInventoryService>;
