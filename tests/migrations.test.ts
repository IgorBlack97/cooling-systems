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
      db.$client.exec("INSERT INTO login_failures (id, login, failed_at) VALUES ('f1', 'ghost', '2026-01-01T00:00:00.000Z')");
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

  describe("0002_create_inventory and 0003_create_orders", () => {
    const NOW = "2026-12-24T00:00:00.000Z";
    const open = () => {
      const db = createDb(join(dir, "test.db"));
      migrate(db, { migrationsFolder: "./migrations" });
      return db.$client;
    };
    const tableNames = (c: ReturnType<typeof open>) =>
      (c.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name);
    const insertSource = (c: ReturnType<typeof open>) =>
      c.exec(`INSERT INTO order_sources VALUES ('src1', 'Prom', NULL, '${NOW}', '${NOW}')`);
    const insertOrder = (c: ReturnType<typeof open>, id: string, number: number, tracking: string | null) =>
      c.prepare(
        `INSERT INTO orders (id, order_number, source_id, tracking_number, sale_amount_kop, tax_coeff_hundredths,
           price_per_gram_kop, print_weight_dg, print_cost_kop, cost_kop, net_profit_kop, payout_kop, created_at, updated_at)
         VALUES (?, ?, 'src1', ?, 100000, 93, 0, 0, 0, 0, 0, 0, '${NOW}', '${NOW}')`,
      ).run(id, number, tracking);

    it("creates the inventory and orders tables with a clean foreign key check", () => {
      const c = open();
      expect(tableNames(c)).toEqual(
        expect.arrayContaining([
          "components", "stores", "batches", "presets", "preset_items",
          "order_sources", "settings", "orders", "order_items",
        ]),
      );
      expect(c.pragma("foreign_key_check")).toEqual([]);
    });

    it("seeds exactly one settings row with 93 and 0 and refuses a second", () => {
      const c = open();
      expect(c.prepare("SELECT id, tax_coeff_hundredths AS t, price_per_gram_kop AS p FROM settings").all()).toEqual([
        { id: 1, t: 93, p: 0 },
      ]);
      expect(() => c.exec(`INSERT INTO settings VALUES (2, 93, 0, '${NOW}')`)).toThrow(/CHECK/);
    });

    it("rejects a duplicate active component name but allows it after archiving", () => {
      const c = open();
      c.exec(`INSERT INTO components VALUES ('c1', 'Fan', NULL, NULL, '${NOW}', '${NOW}')`);
      expect(() => c.exec(`INSERT INTO components VALUES ('c2', 'Fan', NULL, NULL, '${NOW}', '${NOW}')`)).toThrow(/UNIQUE/);
      c.exec(`UPDATE components SET archived_at = '${NOW}' WHERE id = 'c1'`);
      c.exec(`INSERT INTO components VALUES ('c2', 'Fan', NULL, NULL, '${NOW}', '${NOW}')`);
    });

    it("leaves the empty-name rule to the domain, not to SQL", () => {
      const c = open();
      c.exec(`INSERT INTO components VALUES ('c1', '', NULL, NULL, '${NOW}', '${NOW}')`);
    });

    it("accepts two orders with the same tracking number (AC-23)", () => {
      const c = open();
      insertSource(c);
      insertOrder(c, "o1", 1, "20450000000001");
      insertOrder(c, "o2", 2, "20450000000001");
      expect(c.prepare("SELECT count(*) AS n FROM orders WHERE tracking_number = '20450000000001'").get()).toEqual({ n: 2 });
    });

    it("never accepts a repeated order number (AC-65)", () => {
      const c = open();
      insertSource(c);
      insertOrder(c, "o1", 107, null);
      expect(() => insertOrder(c, "o2", 107, null)).toThrow(/UNIQUE/);
    });

    it("reverts both migrations and applies them again, re-seeding settings once", () => {
      const c = open();
      const db = { $client: c } as unknown as ReturnType<typeof createDb>;
      execMigrationFile(db, "./migrations/0003_create_orders.down.sql");
      execMigrationFile(db, "./migrations/0002_create_inventory.down.sql");
      expect(tableNames(c)).not.toContain("components");
      expect(tableNames(c)).not.toContain("orders");
      execMigrationFile(db, "./migrations/0002_create_inventory.sql");
      execMigrationFile(db, "./migrations/0003_create_orders.sql");
      execMigrationFile(db, "./migrations/0003_create_orders.sql");
      expect(c.prepare("SELECT count(*) AS n FROM settings").get()).toEqual({ n: 1 });
      expect(c.pragma("foreign_key_check")).toEqual([]);
    });
  });

  describe("0004_create_allocations and 0005_create_payouts", () => {
    const NOW = "2026-12-24T00:00:00.000Z";
    const open = () => {
      const db = createDb(join(dir, "test.db"));
      migrate(db, { migrationsFolder: "./migrations" });
      const c = db.$client;
      c.exec(`INSERT INTO components VALUES ('c1', 'Fan', NULL, NULL, '${NOW}', '${NOW}')`);
      c.exec(`INSERT INTO batches VALUES ('b1', 'c1', NULL, '2026-01-01', 10, 5000, 0, '${NOW}', '${NOW}')`);
      c.exec(`INSERT INTO order_sources VALUES ('s1', 'Prom', NULL, '${NOW}', '${NOW}')`);
      c.exec(
        `INSERT INTO orders (id, order_number, source_id, sale_amount_kop, tax_coeff_hundredths, price_per_gram_kop,
           print_weight_dg, print_cost_kop, cost_kop, net_profit_kop, payout_kop, created_at, updated_at)
         VALUES ('o1', 1, 's1', 100000, 93, 0, 0, 0, 0, 0, 0, '${NOW}', '${NOW}')`,
      );
      return { db, c };
    };
    const tableNames = (c: ReturnType<typeof open>["c"]) =>
      (c.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name);

    it("creates allocations and payouts with a clean foreign key check", () => {
      const { c } = open();
      expect(tableNames(c)).toEqual(expect.arrayContaining(["allocations", "payouts"]));
      expect(c.pragma("foreign_key_check")).toEqual([]);
    });

    it("keeps a released allocation row (no cascade from anything removes it)", () => {
      const { c } = open();
      c.exec(`INSERT INTO allocations VALUES ('a1', 'o1', 'b1', 2, 5000, '${NOW}', '${NOW}')`);
      expect(c.prepare("SELECT released_at FROM allocations WHERE id = 'a1'").get()).toEqual({ released_at: NOW });
      expect(() => c.exec("DELETE FROM batches WHERE id = 'b1'")).toThrow(/FOREIGN KEY/);
      expect(() => c.exec("DELETE FROM orders WHERE id = 'o1'")).toThrow(/FOREIGN KEY/);
    });

    it("rejects an allocation that points to a missing order", () => {
      const { c } = open();
      expect(() => c.exec(`INSERT INTO allocations VALUES ('a1', 'missing', 'b1', 2, 5000, NULL, '${NOW}')`)).toThrow(
        /FOREIGN KEY/,
      );
    });

    it("allows only one payout per order", () => {
      const { c } = open();
      c.exec(`INSERT INTO payouts (id, order_id, due_kop, given_kop, is_given, given_at, created_at, updated_at) VALUES ('p1', 'o1', 1000, 0, 0, NULL, '${NOW}', '${NOW}')`);
      expect(() => c.exec(`INSERT INTO payouts (id, order_id, due_kop, given_kop, is_given, given_at, created_at, updated_at) VALUES ('p2', 'o1', 1000, 0, 0, NULL, '${NOW}', '${NOW}')`)).toThrow(/UNIQUE/);
    });

    it("lets given_kop exceed due_kop (the father's debt)", () => {
      const { c } = open();
      c.exec(`INSERT INTO payouts (id, order_id, due_kop, given_kop, is_given, given_at, created_at, updated_at) VALUES ('p1', 'o1', 0, 5000, 1, '${NOW}', '${NOW}', '${NOW}')`);
    });

    it("reverts both migrations and applies them again", () => {
      const { db, c } = open();
      c.exec("DELETE FROM batches WHERE 0");
      execMigrationFile(db, "./migrations/0005_create_payouts.down.sql");
      execMigrationFile(db, "./migrations/0004_create_allocations.down.sql");
      expect(tableNames(c)).not.toContain("allocations");
      expect(tableNames(c)).not.toContain("payouts");
      execMigrationFile(db, "./migrations/0004_create_allocations.sql");
      execMigrationFile(db, "./migrations/0005_create_payouts.sql");
      expect(tableNames(c)).toEqual(expect.arrayContaining(["allocations", "payouts"]));
      expect(c.pragma("foreign_key_check")).toEqual([]);
    });
  });

  describe("0006_create_login_locks", () => {
    it("creates the table, reverts it and applies it again", () => {
      const db = createDb(join(dir, "locks.db"));
      migrate(db, { migrationsFolder: "./migrations" });
      const has = () => (db.$client.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'login_locks'").all() as unknown[]).length === 1;
      expect(has()).toBe(true);
      db.$client.exec("INSERT INTO login_locks VALUES ('owner', '2026-12-24T12:15:00.000Z')");
      execMigrationFile(db, "./migrations/0006_create_login_locks.down.sql");
      expect(has()).toBe(false);
      execMigrationFile(db, "./migrations/0006_create_login_locks.sql");
      expect(has()).toBe(true);
    });
  });

  describe("0007_add_order_title", () => {
    it("adds a nullable title, drops it and adds it again", () => {
      const db = createDb(join(dir, "title.db"));
      migrate(db, { migrationsFolder: "./migrations" });
      const columns = () => (db.$client.pragma("table_info(orders)") as { name: string; notnull: number }[]).filter((c) => c.name === "title");
      expect(columns()).toEqual([expect.objectContaining({ name: "title", notnull: 0 })]);
      execMigrationFile(db, "./migrations/0007_add_order_title.down.sql");
      expect(columns()).toEqual([]);
      execMigrationFile(db, "./migrations/0007_add_order_title.sql");
      expect(columns()).toHaveLength(1);
    });
  });
  describe("0008_add_payout_last_given", () => {
    it("adds last_given_kop, backfills it for rows already given, drops it and adds it again", () => {
      const db = createDb(join(dir, "last-given.db"));
      migrate(db, { migrationsFolder: "./migrations" });
      const c = db.$client;
      const column = () => (c.pragma("table_info(payouts)") as { name: string; notnull: number }[]).filter((x) => x.name === "last_given_kop");
      expect(column()).toEqual([expect.objectContaining({ name: "last_given_kop", notnull: 1 })]);

      execMigrationFile(db, "./migrations/0008_add_payout_last_given.down.sql");
      expect(column()).toEqual([]);
      c.pragma("foreign_keys = OFF");
      c.exec(
        "INSERT INTO payouts (id, order_id, due_kop, given_kop, is_given, given_at, created_at, updated_at) VALUES " +
          "('p1', 'o1', 68100, 68100, 1, '2026-12-24T00:00:00.000Z', 't', 't'), ('p2', 'o2', 68100, 68100, 0, NULL, 't', 't')",
      );
      execMigrationFile(db, "./migrations/0008_add_payout_last_given.sql");
      const rows = c.prepare("SELECT id, last_given_kop AS last FROM payouts ORDER BY id").all();
      expect(rows).toEqual([
        { id: "p1", last: 68100 }, // given before the migration: the mark can still be undone (AC-70)
        { id: "p2", last: 0 },
      ]);
    });
  });
  describe("0009_add_login_failure_settled", () => {
    it("adds settled (existing rows count as failed), drops it and adds it again", () => {
      const db = createDb(join(dir, "settled.db"));
      migrate(db, { migrationsFolder: "./migrations" });
      const c = db.$client;
      const column = () => (c.pragma("table_info(login_failures)") as { name: string; notnull: number }[]).filter((x) => x.name === "settled");
      expect(column()).toEqual([expect.objectContaining({ name: "settled", notnull: 1 })]);
      execMigrationFile(db, "./migrations/0009_add_login_failure_settled.down.sql");
      expect(column()).toEqual([]);
      c.exec("INSERT INTO login_failures (id, login, failed_at) VALUES ('f1', 'owner', '2026-12-24T12:00:00.000Z')");
      execMigrationFile(db, "./migrations/0009_add_login_failure_settled.sql");
      expect(c.prepare("SELECT settled FROM login_failures WHERE id = 'f1'").get()).toEqual({ settled: 1 });
    });
  });
});
