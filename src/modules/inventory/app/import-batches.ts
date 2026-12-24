import { type UnitOfWork, uowDb } from "../../../shared/db/unit-of-work";
import { uuidv7 } from "../../../shared/ids";
import { insertImportedBatch } from "../infra/batches-repo";
import { insertComponentRow, listComponentRows } from "../infra/components-repo";
import { insertStoreRow, listStoreRows } from "../infra/stores-repo";

/** Imported batches without a purchase date are placed before every dated one; row order keeps them FIFO. */
export const IMPORT_UNDATED_DATE = "2000-01-01";

export type ImportBatchRow = {
  componentName: string;
  storeName: string | null;
  purchaseDate: string | null;
  initialQuantity: number;
  consumedBeforeImport: number;
  unitPriceKop: number;
};

/**
 * Writes the batches of the one-time import inside the caller's transaction. Components and stores are
 * created by name the first time they appear. Rows are inserted in the given order, so ids (time-ordered)
 * keep the order of the sheet for batches with the same date.
 */
export function importBatchRows(uow: UnitOfWork, rows: readonly ImportBatchRow[], stamp: string) {
  const tx = uowDb(uow);
  const componentIds = new Map(listComponentRows(tx, true).map((c) => [c.name, c.id]));
  const storeIds = new Map(listStoreRows(tx, true).map((s) => [s.name, s.id]));
  let componentsCreated = 0;
  let storesCreated = 0;

  for (const row of rows) {
    let componentId = componentIds.get(row.componentName);
    if (!componentId) {
      componentId = uuidv7();
      insertComponentRow(tx, { id: componentId, name: row.componentName, lowStockThreshold: null, archivedAt: null, createdAt: stamp, updatedAt: stamp });
      componentIds.set(row.componentName, componentId);
      componentsCreated++;
    }
    let storeId: string | null = null;
    if (row.storeName) {
      storeId = storeIds.get(row.storeName) ?? null;
      if (!storeId) {
        storeId = uuidv7();
        insertStoreRow(tx, { id: storeId, name: row.storeName, archivedAt: null, createdAt: stamp, updatedAt: stamp });
        storeIds.set(row.storeName, storeId);
        storesCreated++;
      }
    }
    insertImportedBatch(tx, {
      id: uuidv7(),
      componentId,
      storeId,
      purchaseDate: row.purchaseDate ?? IMPORT_UNDATED_DATE,
      initialQuantity: row.initialQuantity,
      consumedBeforeImport: row.consumedBeforeImport,
      unitPriceKop: row.unitPriceKop,
      createdAt: stamp,
    });
  }
  return { batches: rows.length, components: componentsCreated, stores: storesCreated };
}
