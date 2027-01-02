import type { RowDataPacket } from "mysql2";
import { getPool } from "@/shared/db";
import type { ListFilters } from "../domain/list-filters";
import type { OrderTone } from "../domain/tone";
import { type Order, ORDER_COLUMNS, toOrder } from "./orders";

export async function listOrders(filters: ListFilters): Promise<Order[]> {
  const where = [filters.deleted ? "deleted_at IS NOT NULL" : "deleted_at IS NULL"];
  const values: string[] = [];

  if (filters.search) {
    const pattern = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;
    // A number copied from a card comes in groups, so spaces do not count in a tracking number.
    where.push("(REGEXP_REPLACE(ttn, '[[:space:]]', '') LIKE ? OR customer_name LIKE ?)");
    values.push(pattern(filters.search.replace(/\s/g, "")), pattern(filters.search));
  }
  if (filters.status === "in_work") {
    where.push("status IN ('accepted', 'shipped')");
  } else if (filters.status) {
    where.push("status = ?");
    values.push(filters.status);
  }
  // A cancelled order is owed nothing, so it is neither paid nor unpaid.
  if (filters.paid) {
    where.push("status <> 'cancelled'", filters.paid === "paid" ? "paid_at IS NOT NULL" : "paid_at IS NULL");
  }

  const [rows] = await getPool().execute<RowDataPacket[]>(
    `SELECT ${ORDER_COLUMNS} FROM orders WHERE ${where.join(" AND ")} ORDER BY id DESC`,
    values,
  );
  return rows.map(toOrder);
}

// Independent of the list filters, like the debt. The conditions follow orderTone().
export async function countTones(): Promise<Record<OrderTone, number>> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT COUNT(IF(status = 'accepted', 1, NULL)) AS waiting,
       COUNT(IF(status = 'shipped', 1, NULL)) AS shipped,
       COUNT(IF(status = 'done' AND paid_at IS NULL, 1, NULL)) AS done,
       COUNT(IF(status = 'done' AND paid_at IS NOT NULL, 1, NULL)) AS paid,
       COUNT(IF(status = 'cancelled', 1, NULL)) AS cancelled
     FROM orders WHERE deleted_at IS NULL`,
  );
  const { waiting, shipped, done, paid, cancelled } = rows[0];
  return { waiting, shipped, done, paid, cancelled };
}

export type Debt = {
  // Done and not paid yet.
  active: string;
  // Accepted or shipped and not paid yet.
  expected: string;
};

// Independent of the list filters: everything still owed to the contractor.
export async function getDebt(): Promise<Debt> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT
       CAST(COALESCE(SUM(IF(status = 'done', COALESCE(contractor_manual_amount, contractor_auto_amount), 0)), 0)
            AS DECIMAL(14, 2)) AS active,
       CAST(COALESCE(SUM(IF(status <> 'done', COALESCE(contractor_manual_amount, contractor_auto_amount), 0)), 0)
            AS DECIMAL(14, 2)) AS expected
     FROM orders
     WHERE deleted_at IS NULL AND paid_at IS NULL AND status <> 'cancelled'`,
  );
  const { active, expected } = rows[0];
  return { active, expected };
}
