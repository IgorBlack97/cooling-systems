import { readFileSync } from "node:fs";
import type { Db } from "../../src/shared/db/client";

/** Runs a migration file statement by statement (drizzle-kit `--> statement-breakpoint` separators). */
export function execMigrationFile(db: Db, file: string) {
  const statements = readFileSync(file, "utf8")
    .split("--> statement-breakpoint")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const statement of statements) db.$client.exec(statement);
}
