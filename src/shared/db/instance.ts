import { createDb, type Db } from "./client";

const globalForDb = globalThis as unknown as { __coolingDb?: Db };

/** The process-wide database handle (one per server process, kept across dev reloads). */
export function getDb(): Db {
  globalForDb.__coolingDb ??= createDb(process.env.DATABASE_URL ?? "./data/app.db");
  return globalForDb.__coolingDb;
}
