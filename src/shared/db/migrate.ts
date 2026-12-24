import { dirname } from "node:path";
import { existsSync, statSync } from "node:fs";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { AppError } from "../errors";
import { createDb } from "./client";

/**
 * Applies the journaled migrations (`*.down.sql` files are not in the journal, so they are never run).
 * Safe to repeat. Refuses to start when the data directory is missing instead of creating a
 * database in an unintended place (e.g. the read-only image layer).
 */
export function runMigrations(file: string, migrationsFolder: string): void {
  const dir = dirname(file);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    throw new AppError("db.unavailable", `Database directory is missing or not a directory: ${dir} (database file ${file})`);
  }
  let db: ReturnType<typeof createDb>;
  try {
    db = createDb(file);
  } catch (error) {
    throw new AppError("db.unavailable", `Cannot open the database ${file}: ${(error as Error).message}`);
  }
  try {
    migrate(db, { migrationsFolder });
  } finally {
    db.$client.close();
  }
}
