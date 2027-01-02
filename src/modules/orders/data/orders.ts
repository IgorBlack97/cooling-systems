import type { ResultSetHeader, RowDataPacket } from "mysql2";
import type { PoolConnection } from "mysql2/promise";
import { getPool } from "@/shared/db";
import type { Amounts } from "../domain/amounts";
import type { OrderStatus, Source } from "../domain/order";
import type { OrderData } from "../domain/order-schema";

export type Order = Amounts & {
  id: number;
  status: OrderStatus;
  ttn: string;
  kitName: string | null;
  customerName: string | null;
  phone: string | null;
  source: Source | null;
  comment: string | null;
  kitCount: number;
  weightGrams: string;
  salePrice: string;
  gramPrice: string;
  taxPercent: string;
  taxExempt: boolean;
  ownerFeePerKit: string;
  extraCost: string;
  contractorManual: string | null;
  paidAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
};

export const ORDER_COLUMNS = `id, status, ttn, kit_name AS kitName, customer_name AS customerName, phone, source,
  comment, kit_count AS kitCount, weight_grams AS weightGrams, sale_price AS salePrice, gram_price AS gramPrice,
  tax_percent AS taxPercent, tax_exempt AS taxExempt, owner_fee_per_kit AS ownerFeePerKit, extra_cost AS extraCost,
  cost_amount AS cost, after_tax_amount AS afterTax, margin_amount AS margin, contractor_auto_amount AS contractorAuto,
  contractor_manual_amount AS contractorManual, paid_at AS paidAt, deleted_at AS deletedAt, created_at AS createdAt`;

export function toOrder(row: RowDataPacket): Order {
  return { ...row, taxExempt: Boolean(row.taxExempt) } as Order;
}

export async function getOrder(id: number): Promise<Order | null> {
  const [rows] = await getPool().execute<RowDataPacket[]>(`SELECT ${ORDER_COLUMNS} FROM orders WHERE id = ?`, [id]);
  return rows.length ? toOrder(rows[0]) : null;
}

export async function lockOrder(connection: PoolConnection, id: number): Promise<Order | null> {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT ${ORDER_COLUMNS} FROM orders WHERE id = ? FOR UPDATE`,
    [id],
  );
  return rows.length ? toOrder(rows[0]) : null;
}

// Everything the form holds; the amounts are written separately once the parts are known.
function formValues(data: OrderData) {
  return [
    data.ttn,
    data.kitName,
    data.customerName,
    data.phone,
    data.source,
    data.comment,
    data.kitCount,
    data.weightGrams,
    data.salePrice,
    data.gramPrice,
    data.taxPercent,
    data.taxExempt,
    data.ownerFeePerKit,
    data.extraCost,
    data.contractorManual,
  ];
}

const FORM_COLUMNS = [
  "ttn",
  "kit_name",
  "customer_name",
  "phone",
  "source",
  "comment",
  "kit_count",
  "weight_grams",
  "sale_price",
  "gram_price",
  "tax_percent",
  "tax_exempt",
  "owner_fee_per_kit",
  "extra_cost",
  "contractor_manual_amount",
];

export async function insertOrder(connection: PoolConnection, formKey: string, data: OrderData): Promise<number> {
  const [result] = await connection.execute<ResultSetHeader>(
    `INSERT INTO orders (form_key, ${FORM_COLUMNS.join(", ")},
       cost_amount, after_tax_amount, margin_amount, contractor_auto_amount)
     VALUES (?, ${FORM_COLUMNS.map(() => "?").join(", ")}, 0, 0, 0, 0)`,
    [formKey, ...formValues(data)],
  );
  return result.insertId;
}

export async function updateForm(connection: PoolConnection, id: number, data: OrderData): Promise<void> {
  await connection.execute(
    `UPDATE orders SET ${FORM_COLUMNS.map((column) => `${column} = ?`).join(", ")} WHERE id = ?`,
    [...formValues(data), id],
  );
}

export async function writeAmounts(connection: PoolConnection, id: number, amounts: Amounts): Promise<void> {
  await connection.execute(
    `UPDATE orders SET cost_amount = ?, after_tax_amount = ?, margin_amount = ?, contractor_auto_amount = ?
     WHERE id = ?`,
    [amounts.cost, amounts.afterTax, amounts.margin, amounts.contractorAuto, id],
  );
}

export async function findOrderIdByFormKey(formKey: string): Promise<number | null> {
  const [rows] = await getPool().execute<RowDataPacket[]>("SELECT id FROM orders WHERE form_key = ?", [formKey]);
  return rows.length ? rows[0].id : null;
}

// Spaces of any kind do not count: a number copied from a card or a web page comes in groups.
export async function findByTtn(ttn: string, excludeId: number): Promise<{ id: number; status: OrderStatus }[]> {
  const [rows] = await getPool().execute<RowDataPacket[]>(
    `SELECT id, status FROM orders
     WHERE REGEXP_REPLACE(ttn, '[[:space:]]', '') = ? AND deleted_at IS NULL AND id <> ? ORDER BY id`,
    [ttn.replace(/\s/g, ""), excludeId],
  );
  return rows.map((row) => ({ id: row.id, status: row.status }));
}

export async function writeStatus(connection: PoolConnection, id: number, status: OrderStatus): Promise<void> {
  await connection.execute("UPDATE orders SET status = ? WHERE id = ?", [status, id]);
}

// Weight and rates stay: only the money becomes zero.
export async function writeCancelled(connection: PoolConnection, id: number): Promise<void> {
  await connection.execute(
    `UPDATE orders SET status = 'cancelled', sale_price = 0, extra_cost = 0, cost_amount = 0,
       after_tax_amount = 0, margin_amount = 0, contractor_auto_amount = 0, contractor_manual_amount = NULL
     WHERE id = ?`,
    [id],
  );
}

export async function writeDeleted(connection: PoolConnection, id: number): Promise<void> {
  await connection.execute("UPDATE orders SET deleted_at = UTC_TIMESTAMP() WHERE id = ?", [id]);
}

// The first payment date is kept when the mark is set again.
export async function writePaid(connection: PoolConnection, id: number, paid: boolean): Promise<void> {
  await connection.execute(
    "UPDATE orders SET paid_at = IF(?, COALESCE(paid_at, UTC_TIMESTAMP()), NULL) WHERE id = ?",
    [paid ? 1 : 0, id],
  );
}
