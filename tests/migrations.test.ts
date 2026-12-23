import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../src/shared/db/client";

describe("migrations", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "cooling-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("apply to a fresh SQLite file and are idempotent on re-run", () => {
    const db = createDb(join(dir, "test.db"));
    migrate(db, { migrationsFolder: "./migrations" });
    migrate(db, { migrationsFolder: "./migrations" });
    expect(db.$client.pragma("integrity_check", { simple: true })).toBe("ok");
  });
});
