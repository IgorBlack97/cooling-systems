import type { Db } from "../../../shared/db/client";
import { runInTransaction, uowDb } from "../../../shared/db/unit-of-work";
import { AppError } from "../../../shared/errors";
import { uuidv7 } from "../../../shared/ids";
import { canDeleteSource, validateSourceName } from "../domain/source-name";
import {
  countSourceUsage,
  deleteSourceRow,
  findSourceRow,
  insertSourceRow,
  listSourceRows,
  updateSourceRow,
} from "../infra/sources-repo";

const notFound = () => new AppError("catalog.not_found", "Запис не знайдено");

export type SourcesDeps = { db: Db; now?: () => Date };

export function createOrderSourcesService({ db, now = () => new Date() }: SourcesDeps) {
  const stamp = () => now().toISOString();
  return {
    listSources(options: { includeArchived?: boolean } = {}) {
      return [...listSourceRows(db, options.includeArchived ?? false)].sort((a, b) => a.name.localeCompare(b.name, "uk"));
    },

    createSource(input: { name: string }): { id: string } {
      return runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const name = validateSourceName(input.name, listSourceRows(tx, false));
        const id = uuidv7();
        insertSourceRow(tx, { id, name, archivedAt: null, createdAt: stamp(), updatedAt: stamp() });
        return { id };
      });
    },

    renameSource(id: string, rawName: string): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        if (!findSourceRow(tx, id)) throw notFound();
        updateSourceRow(tx, id, { name: validateSourceName(rawName, listSourceRows(tx, false), id), updatedAt: stamp() });
      });
    },

    archiveSource(id: string): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        const row = findSourceRow(tx, id);
        if (!row) throw notFound();
        if (!row.archivedAt) updateSourceRow(tx, id, { archivedAt: stamp(), updatedAt: stamp() });
      });
    },

    deleteSource(id: string): void {
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        if (!findSourceRow(tx, id)) throw notFound();
        canDeleteSource({ usedCount: countSourceUsage(tx, id) });
        deleteSourceRow(tx, id);
      });
    },
  };
}
export type OrderSourcesService = ReturnType<typeof createOrderSourcesService>;
