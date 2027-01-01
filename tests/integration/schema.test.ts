import type { RowDataPacket } from "mysql2";
import { afterAll, expect, test } from "vitest";
import { getPool } from "@/shared/db";

afterAll(async () => {
  await getPool().end();
});

test("migrations create the feature tables", async () => {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT table_name AS name FROM information_schema.tables
     WHERE table_schema = DATABASE() AND table_name <> 'schema_migrations'
     ORDER BY table_name`,
  );

  expect(rows.map((row) => row.name)).toEqual([
    "batch_events",
    "batches",
    "notification_cards",
    "notification_sender",
    "order_events",
    "order_parts",
    "order_presets",
    "orders",
    "settings",
  ]);
});

test("the settings row is seeded", async () => {
  const [rows] = await getPool().query("SELECT id, gram_price, tax_percent, owner_fee_per_kit FROM settings");

  expect(rows).toEqual([{ id: 1, gram_price: "0.6000", tax_percent: "7.00", owner_fee_per_kit: "100.00" }]);
});

test("the notification sender row is seeded switched off", async () => {
  const [rows] = await getPool().query("SELECT id, state, error, quiet_up_to_order_id, chat_id FROM notification_sender");

  expect(rows).toEqual([{ id: 1, state: "off", error: null, quiet_up_to_order_id: 0, chat_id: null }]);
});
