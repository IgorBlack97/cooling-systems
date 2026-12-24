import { afterEach, describe, expect, it } from "vitest";
import { makeTestDb } from "../../../tests/helpers/test-db";

describe("createDb", () => {
  const handles: Array<{ cleanup(): void }> = [];
  afterEach(() => handles.splice(0).forEach((h) => h.cleanup()));

  it("enables WAL and foreign keys", () => {
    const t = makeTestDb();
    handles.push(t);
    expect(t.db.$client.pragma("journal_mode", { simple: true })).toBe("wal");
    expect(t.db.$client.pragma("foreign_keys", { simple: true })).toBe(1);
  });

  it("rejects a row that points to a missing parent", () => {
    const t = makeTestDb();
    handles.push(t);
    const c = t.db.$client;
    c.exec("CREATE TABLE parent (id TEXT PRIMARY KEY)");
    c.exec("CREATE TABLE child (id TEXT PRIMARY KEY, parent_id TEXT NOT NULL REFERENCES parent(id))");
    expect(() => c.exec("INSERT INTO child VALUES ('c1', 'missing')")).toThrow(/FOREIGN KEY/);
  });
});
