import type { Db } from "../../../shared/db/client";
import { runInTransaction, uowDb } from "../../../shared/db/unit-of-work";
import { AppError, validationError } from "../../../shared/errors";
import { uuidv7 } from "../../../shared/ids";
import { remaining } from "../domain/batches";
import { canArchiveComponent, canDelete, validateName, validateThreshold } from "../domain/catalog";
import { loadBatches } from "../infra/batches-repo";
import { activeComponentExists } from "../infra/catalog-repo";
import {
  countActivePresetsWith,
  countComponentUsage,
  deleteComponentRow,
  findComponentRow,
  insertComponentRow,
  listComponentRows,
  updateComponentRow,
} from "../infra/components-repo";
import {
  deletePresetRow,
  findPresetRow,
  insertPresetRow,
  listPresetRows,
  type PresetLine,
  presetLines,
  replacePresetItems,
  updatePresetRow,
} from "../infra/presets-repo";
import {
  countStoreUsage,
  deleteStoreRow,
  findStoreRow,
  insertStoreRow,
  listStoreRows,
  updateStoreRow,
} from "../infra/stores-repo";

export type PresetItemInput = { componentId: string; quantity: number };
export type PresetView = { id: string; name: string; archived: boolean; items: PresetLine[] };
export type ListOptions = { includeArchived?: boolean };

const notFound = () => new AppError("catalog.not_found", "Запис не знайдено");

const byName = <T extends { name: string }>(rows: T[]) => [...rows].sort((a, b) => a.name.localeCompare(b.name, "uk"));

export type CatalogDeps = { db: Db; now?: () => Date };

export function createCatalogService({ db, now = () => new Date() }: CatalogDeps) {
  const stamp = () => now().toISOString();

  function checkPresetItems(tx: Db, items: readonly PresetItemInput[]): void {
    if (items.length === 0) throw validationError("items", "Додайте до пресета хоча б один компонент");
    const seen = new Set<string>();
    for (const item of items) {
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        throw validationError("quantity", "Кількість має бути цілим числом більше нуля");
      }
      if (seen.has(item.componentId)) throw validationError("items", "Кожен компонент може бути в пресеті лише один раз");
      seen.add(item.componentId);
      if (!activeComponentExists(tx, item.componentId)) {
        throw validationError("component", "Пресет містить недоступний чи архівований компонент: замініть його");
      }
    }
  }

  function toPresetView(tx: Db, row: { id: string; name: string; archivedAt: string | null }): PresetView {
    return { id: row.id, name: row.name, archived: row.archivedAt !== null, items: presetLines(tx, row.id) };
  }

  return {
    // ---- components -------------------------------------------------------------------------
    createComponent(input: { name: string; lowStockThreshold?: string | number | null }): { id: string } {
      return runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const name = validateName(input.name, listComponentRows(tx, false));
        const threshold = validateThreshold(input.lowStockThreshold);
        const id = uuidv7();
        insertComponentRow(tx, { id, name, lowStockThreshold: threshold, archivedAt: null, createdAt: stamp(), updatedAt: stamp() });
        return { id };
      });
    },

    renameComponent(id: string, rawName: string): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        if (!findComponentRow(tx, id)) throw notFound();
        const name = validateName(rawName, listComponentRows(tx, false), id);
        updateComponentRow(tx, id, { name, updatedAt: stamp() });
      });
    },

    /** Name and threshold of one record in one transaction: a refused field leaves the other one unchanged too. */
    updateComponent(id: string, changes: { name?: string; lowStockThreshold?: string | number | null }): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        if (!findComponentRow(tx, id)) throw notFound();
        const name = changes.name !== undefined ? validateName(changes.name, listComponentRows(tx, false), id) : undefined;
        const threshold = changes.lowStockThreshold !== undefined ? validateThreshold(changes.lowStockThreshold) : undefined;
        updateComponentRow(tx, id, {
          ...(name !== undefined && { name }),
          ...(threshold !== undefined && { lowStockThreshold: threshold }),
          updatedAt: stamp(),
        });
      });
    },

    setThreshold(id: string, raw: string | number | null | undefined): void {
      const threshold = validateThreshold(raw);
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        if (!findComponentRow(tx, id)) throw notFound();
        updateComponentRow(tx, id, { lowStockThreshold: threshold, updatedAt: stamp() });
      });
    },

    archiveComponent(id: string): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const row = findComponentRow(tx, id);
        if (!row) throw notFound();
        if (row.archivedAt) return;
        canArchiveComponent({
          remaining: loadBatches(tx, { componentId: id }).reduce((sum, b) => sum + Math.max(remaining(b), 0), 0),
          inActivePresets: countActivePresetsWith(tx, id),
        });
        updateComponentRow(tx, id, { archivedAt: stamp(), updatedAt: stamp() });
      });
    },

    deleteComponent(id: string): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        if (!findComponentRow(tx, id)) throw notFound();
        canDelete({ usedCount: countComponentUsage(tx, id) });
        try {
          deleteComponentRow(tx, id);
        } catch (error) {
          // An order (owned by another module) may still reference the component.
          if ((error as { code?: string }).code === "SQLITE_CONSTRAINT_FOREIGNKEY") canDelete({ usedCount: 1 });
          throw error;
        }
      });
    },

    listComponents(options: ListOptions = {}) {
      return byName(listComponentRows(db, options.includeArchived ?? false));
    },

    // ---- stores -----------------------------------------------------------------------------
    createStore(input: { name: string }): { id: string } {
      return runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const name = validateName(input.name, listStoreRows(tx, false));
        const id = uuidv7();
        insertStoreRow(tx, { id, name, archivedAt: null, createdAt: stamp(), updatedAt: stamp() });
        return { id };
      });
    },

    renameStore(id: string, rawName: string): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        if (!findStoreRow(tx, id)) throw notFound();
        updateStoreRow(tx, id, { name: validateName(rawName, listStoreRows(tx, false), id), updatedAt: stamp() });
      });
    },

    archiveStore(id: string): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const row = findStoreRow(tx, id);
        if (!row) throw notFound();
        if (!row.archivedAt) updateStoreRow(tx, id, { archivedAt: stamp(), updatedAt: stamp() });
      });
    },

    deleteStore(id: string): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        if (!findStoreRow(tx, id)) throw notFound();
        canDelete({ usedCount: countStoreUsage(tx, id) });
        deleteStoreRow(tx, id);
      });
    },

    listStores(options: ListOptions = {}) {
      return byName(listStoreRows(db, options.includeArchived ?? false));
    },

    // ---- presets ----------------------------------------------------------------------------
    createPreset(input: { name: string; items: PresetItemInput[] }): { id: string } {
      return runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const name = validateName(input.name, listPresetRows(tx, false));
        checkPresetItems(tx, input.items);
        const id = uuidv7();
        insertPresetRow(tx, { id, name, archivedAt: null, createdAt: stamp(), updatedAt: stamp() });
        replacePresetItems(tx, id, input.items.map((i) => ({ id: uuidv7(), ...i })));
        return { id };
      });
    },

    /** Renames and/or replaces the composition; orders created earlier keep their own copy (T17). */
    updatePreset(id: string, changes: { name?: string; items?: PresetItemInput[] }): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        if (!findPresetRow(tx, id)) throw notFound();
        const name = changes.name !== undefined ? validateName(changes.name, listPresetRows(tx, false), id) : undefined;
        if (changes.items) checkPresetItems(tx, changes.items);
        if (name !== undefined) updatePresetRow(tx, id, { name, updatedAt: stamp() });
        if (changes.items) {
          replacePresetItems(tx, id, changes.items.map((i) => ({ id: uuidv7(), ...i })));
          updatePresetRow(tx, id, { updatedAt: stamp() });
        }
      });
    },

    archivePreset(id: string): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const row = findPresetRow(tx, id);
        if (!row) throw notFound();
        if (!row.archivedAt) updatePresetRow(tx, id, { archivedAt: stamp(), updatedAt: stamp() });
      });
    },

    /** Orders keep a copy of the kit, so a preset never has history to protect: it is removed physically. */
    deletePreset(id: string): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        if (!findPresetRow(tx, id)) throw notFound();
        deletePresetRow(tx, id);
      });
    },

    listPresets(options: ListOptions = {}): PresetView[] {
      return byName(listPresetRows(db, options.includeArchived ?? false)).map((row) => toPresetView(db, row));
    },

    getPresetComposition(id: string): PresetLine[] {
      if (!findPresetRow(db, id)) throw notFound();
      return presetLines(db, id);
    },
  };
}

export type CatalogService = ReturnType<typeof createCatalogService>;
