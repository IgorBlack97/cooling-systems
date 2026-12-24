import { afterEach, describe, expect, it } from "vitest";
import { makeTestDb } from "../../../tests/helpers/test-db";
import { AppError } from "../errors";
import { runInTransaction, uowClient } from "./unit-of-work";

describe("runInTransaction", () => {
  const handles: Array<{ cleanup(): void }> = [];
  afterEach(() => handles.splice(0).forEach((h) => h.cleanup()));

  function setup() {
    const t = makeTestDb();
    handles.push(t);
    t.db.$client.exec("CREATE TABLE t (id TEXT PRIMARY KEY)");
    return t.db;
  }
  const count = (db: ReturnType<typeof setup>) =>
    (db.$client.prepare("SELECT count(*) AS n FROM t").get() as { n: number }).n;

  it("commits and returns the callback result", () => {
    const db = setup();
    const result = runInTransaction(db, (uow) => {
      uowClient(uow).exec("INSERT INTO t VALUES ('a')");
      return 42;
    });
    expect(result).toBe(42);
    expect(count(db)).toBe(1);
  });

  it("rolls back everything and rethrows an AppError", () => {
    const db = setup();
    expect(() =>
      runInTransaction(db, (uow) => {
        uowClient(uow).exec("INSERT INTO t VALUES ('a')");
        throw new AppError("x.fail", "boom");
      }),
    ).toThrowError(AppError);
    expect(count(db)).toBe(0);
  });

  it("rolls back on any other exception too", () => {
    const db = setup();
    expect(() =>
      runInTransaction(db, (uow) => {
        uowClient(uow).exec("INSERT INTO t VALUES ('a')");
        throw new Error("plain");
      }),
    ).toThrow("plain");
    expect(count(db)).toBe(0);
  });

  it("takes the write lock immediately (BEGIN IMMEDIATE)", () => {
    const db = setup();
    runInTransaction(db, () => {
      expect(db.$client.inTransaction).toBe(true);
      // a second writer connection must be refused right away
      const other = new (db.$client.constructor as new (f: string) => typeof db.$client)(db.$client.name);
      other.pragma("busy_timeout = 0");
      expect(() => other.exec("BEGIN IMMEDIATE")).toThrow(/locked|busy/i);
      other.close();
    });
    expect(db.$client.inTransaction).toBe(false);
  });
});
