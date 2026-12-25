import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { orders } from "./orders";

export const payouts = sqliteTable(
  "payouts",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id),
    dueKop: integer("due_kop").notNull(),
    givenKop: integer("given_kop").notNull().default(0),
    /** The cash the last «віддано» mark added to given_kop: «Зняти відмітку» takes back only this (ADR-0006). */
    lastGivenKop: integer("last_given_kop").notNull().default(0),
    isGiven: integer("is_given").notNull().default(0),
    givenAt: text("given_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("payouts_order_id_unique").on(t.orderId),
    check("payouts_due_kop_check", sql`${t.dueKop} >= 0`),
    check("payouts_given_kop_check", sql`${t.givenKop} >= 0`),
    check("payouts_is_given_check", sql`${t.isGiven} IN (0, 1)`),
  ],
);
