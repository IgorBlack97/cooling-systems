import { getPool } from "@/shared/db";

// Every test starts from an empty database with the seeded rates.
export async function resetDatabase() {
  const pool = getPool();
  await pool.query("DELETE FROM order_parts");
  await pool.query("DELETE FROM orders");
  await pool.query("DELETE FROM batches");
  await pool.query("UPDATE settings SET gram_price = 0.60, tax_percent = 7, owner_fee_per_kit = 100 WHERE id = 1");
}
