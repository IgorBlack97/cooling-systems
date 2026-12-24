import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { createDb } from "../../src/shared/db/client";

export type TestDb = ReturnType<typeof makeTestDb>;

/** A fresh SQLite file with every migration from `migrations/` applied. */
export function makeTestDb() {
  const dir = mkdtempSync(join(tmpdir(), "cooling-test-"));
  const db = createDb(join(dir, "test.db"));
  migrate(db, { migrationsFolder: "./migrations" });
  return {
    db,
    cleanup() {
      db.$client.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
