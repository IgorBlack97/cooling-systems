import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../src/shared/db/client";
import { execMigrationFile } from "./helpers/sql-files";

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

  describe("0001_create_auth", () => {
    const tables = (db: ReturnType<typeof createDb>) =>
      (
        db.$client
          .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_\\_%' ESCAPE '\\'")
          .all() as { name: string }[]
      ).map((r) => r.name);

    it("creates accounts, sessions and login_failures", () => {
      const db = createDb(join(dir, "test.db"));
      migrate(db, { migrationsFolder: "./migrations" });
      expect(tables(db)).toEqual(expect.arrayContaining(["accounts", "sessions", "login_failures"]));
      expect(db.$client.pragma("foreign_key_check")).toEqual([]);
    });

    it("indexes the sessions foreign key", () => {
      const db = createDb(join(dir, "test.db"));
      migrate(db, { migrationsFolder: "./migrations" });
      const names = (db.$client.pragma("index_list(sessions)") as { name: string }[]).map((i) => i.name);
      expect(names).toContain("idx_sessions_account_id");
    });

    it("accepts login_failures for a login that has no account", () => {
      const db = createDb(join(dir, "test.db"));
      migrate(db, { migrationsFolder: "./migrations" });
      db.$client.exec("INSERT INTO login_failures VALUES ('f1', 'ghost', '2026-01-01T00:00:00.000Z')");
    });

    it("deletes sessions together with their account", () => {
      const db = createDb(join(dir, "test.db"));
      migrate(db, { migrationsFolder: "./migrations" });
      db.$client.exec("INSERT INTO accounts VALUES ('a1', 'igor', 'h', 'now', 'now')");
      db.$client.exec("INSERT INTO sessions VALUES ('s1', 'a1', 't', 'now', 'now')");
      db.$client.exec("DELETE FROM accounts WHERE id = 'a1'");
      expect(db.$client.prepare("SELECT count(*) AS n FROM sessions").get()).toEqual({ n: 0 });
    });

    it("reverts and applies again", () => {
      const db = createDb(join(dir, "test.db"));
      migrate(db, { migrationsFolder: "./migrations" });
      execMigrationFile(db, "./migrations/0001_create_auth.down.sql");
      expect(tables(db)).not.toContain("accounts");
      execMigrationFile(db, "./migrations/0001_create_auth.sql");
      expect(tables(db)).toContain("accounts");
    });
  });
});
