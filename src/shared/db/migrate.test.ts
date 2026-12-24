import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AppError } from "../errors";
import { runMigrations } from "./migrate";

describe("runMigrations", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "cooling-migrate-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const tables = (file: string) => {
    const c = new Database(file, { readonly: true });
    const names = (c.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map(
      (r) => r.name,
    );
    c.close();
    return names;
  };

  it("creates the database file and applies every migration", () => {
    const file = join(dir, "app.db");
    runMigrations(file, "./migrations");
    expect(tables(file)).toEqual(expect.arrayContaining(["accounts", "orders", "allocations", "payouts"]));
  });

  it("is safe to run twice on the same database", () => {
    const file = join(dir, "app.db");
    runMigrations(file, "./migrations");
    expect(() => runMigrations(file, "./migrations")).not.toThrow();
  });

  it("ignores *.down.sql files that sit beside the journaled migrations", () => {
    const file = join(dir, "app.db");
    runMigrations(file, "./migrations");
    expect(tables(file)).toContain("accounts"); // a down file applied by mistake would drop it
  });

  it("fails with a clear AppError when the data directory is missing", () => {
    const file = join(dir, "no-such-volume", "app.db");
    expect(() => runMigrations(file, "./migrations")).toThrowError(AppError);
    try {
      runMigrations(file, "./migrations");
    } catch (e) {
      expect((e as AppError).code).toBe("db.unavailable");
      expect((e as AppError).message).toContain(file);
    }
  });

  it("fails with a clear AppError when the data directory is a file", () => {
    const blocker = join(dir, "data");
    writeFileSync(blocker, "x");
    expect(() => runMigrations(join(blocker, "app.db"), "./migrations")).toThrowError(AppError);
    mkdirSync(join(dir, "ok"));
  });
});
