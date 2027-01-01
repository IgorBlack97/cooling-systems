import type { ResultSetHeader } from "mysql2";
import { getPool } from "@/shared/db";

// Every test starts from an empty database with the seeded rates and the sender switched off.
export async function resetDatabase() {
  const pool = getPool();
  await pool.query("DELETE FROM notification_cards");
  await pool.query("DELETE FROM order_events");
  await pool.query("DELETE FROM batch_events");
  await pool.query("DELETE FROM order_parts");
  await pool.query("DELETE FROM orders");
  await pool.query("DELETE FROM batches");
  await pool.query("DELETE FROM order_presets");
  await pool.query("UPDATE settings SET gram_price = 0.60, tax_percent = 7, owner_fee_per_kit = 100 WHERE id = 1");
  await setSenderState({ state: "off", error: null, quiet_up_to_order_id: 0, chat_id: null });
}

export async function setSenderState(values: Record<string, unknown>) {
  await getPool().query("UPDATE notification_sender SET ? WHERE id = 1", [values]);
}

async function insert(table: string, row: Record<string, unknown>): Promise<number> {
  const [result] = await getPool().query<ResultSetHeader>("INSERT INTO ?? SET ?", [table, row]);
  return result.insertId;
}

// All data here is invented.
export function makeBatch(overrides: Record<string, unknown> = {}) {
  return insert("batches", {
    kind: "cooler",
    name: "Cooler 92",
    shop: "Test shop",
    quantity: 40,
    remaining: 40,
    price_mode: "total",
    price_amount: "5213.00",
    received_at: new Date(),
    ...overrides,
  });
}

export function makeOrder(overrides: Record<string, unknown> = {}) {
  return insert("orders", {
    form_key: crypto.randomUUID(),
    ttn: "TEST-1",
    kit_count: 1,
    weight_grams: "120.00",
    sale_price: "1600.00",
    gram_price: "0.6000",
    tax_percent: "7.00",
    owner_fee_per_kit: "100.00",
    cost_amount: "792.00",
    after_tax_amount: "1488.00",
    margin_amount: "696.00",
    contractor_auto_amount: "596.00",
    ...overrides,
  });
}

export function makeOrderPart(orderId: number, batchId: number, overrides: Record<string, unknown> = {}) {
  return insert("order_parts", {
    order_id: orderId,
    batch_id: batchId,
    kind: "cooler",
    name: "Cooler 92",
    price_mode: "total",
    price_amount: "5213.00",
    batch_quantity: 40,
    quantity: 1,
    ...overrides,
  });
}

export function makeCard(orderId: number, overrides: Record<string, unknown> = {}) {
  return insert("notification_cards", { order_id: orderId, ...overrides });
}
