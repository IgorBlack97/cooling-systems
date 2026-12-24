import type { Db } from "./client";

declare const unitOfWorkBrand: unique symbol;

/** Opaque handle of one open transaction; modules pass it through `app` into `infra` and never look inside. */
export type UnitOfWork = { readonly [unitOfWorkBrand]: true };

type Internals = { db: Db };
const internals = new WeakMap<UnitOfWork, Internals>();

/** For `infra` repositories only: the Drizzle handle bound to the open transaction. */
export function uowDb(uow: UnitOfWork): Db {
  const found = internals.get(uow);
  if (!found) throw new Error("Unknown UnitOfWork");
  return found.db;
}

/** For `infra` code that needs the raw driver connection of the transaction. */
export function uowClient(uow: UnitOfWork): Db["$client"] {
  return uowDb(uow).$client;
}

/**
 * Runs `fn` in one `BEGIN IMMEDIATE` transaction. Any exception (AppError included) rolls
 * everything back and is rethrown. `fn` must be synchronous: no hashing or network inside.
 */
export function runInTransaction<T>(db: Db, fn: (uow: UnitOfWork) => T): T {
  const client = db.$client;
  const uow = {} as UnitOfWork;
  internals.set(uow, { db });
  client.exec("BEGIN IMMEDIATE");
  try {
    const result = fn(uow);
    client.exec("COMMIT");
    return result;
  } catch (error) {
    if (client.inTransaction) client.exec("ROLLBACK");
    throw error;
  } finally {
    internals.delete(uow);
  }
}
