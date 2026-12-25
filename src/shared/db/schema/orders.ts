import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { components } from "./inventory";

export const orderSources = sqliteTable(
  "order_sources",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    archivedAt: text("archived_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("uq_order_sources_active_name").on(t.name).where(sql`${t.archivedAt} IS NULL`)],
);

// Singleton row (id = 1), seeded by migration 0003.
export const settings = sqliteTable(
  "settings",
  {
    id: integer("id").primaryKey(),
    taxCoeffHundredths: integer("tax_coeff_hundredths").notNull(),
    pricePerGramKop: integer("price_per_gram_kop").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    check("settings_singleton_check", sql`${t.id} = 1`),
    check("settings_tax_coeff_hundredths_check", sql`${t.taxCoeffHundredths} BETWEEN 1 AND 100`),
    check("settings_price_per_gram_kop_check", sql`${t.pricePerGramKop} >= 0`),
  ],
);

export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    orderNumber: integer("order_number").notNull(),
    origin: text("origin").notNull().default("system"),
    sourceId: text("source_id")
      .notNull()
      .references(() => orderSources.id),
    customerName: text("customer_name"),
    trackingNumber: text("tracking_number"),
    // The name written in the old spreadsheet; only imported orders have one.
    title: text("title"),
    paymentStatus: text("payment_status").notNull().default("unpaid"),
    deliveryStatus: text("delivery_status").notNull().default("not_shipped"),
    cancelledAt: text("cancelled_at"),
    lossKop: integer("loss_kop"),
    saleAmountKop: integer("sale_amount_kop").notNull(),
    taxExempt: integer("tax_exempt").notNull().default(0),
    taxCoeffHundredths: integer("tax_coeff_hundredths").notNull(),
    pricePerGramKop: integer("price_per_gram_kop").notNull(),
    printWeightDg: integer("print_weight_dg").notNull(),
    printCostKop: integer("print_cost_kop").notNull(),
    costKop: integer("cost_kop").notNull(),
    netProfitKop: integer("net_profit_kop").notNull(),
    payoutKop: integer("payout_kop").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("orders_order_number_unique").on(t.orderNumber),
    index("idx_orders_source_id").on(t.sourceId),
    index("idx_orders_tracking_number").on(t.trackingNumber).where(sql`${t.trackingNumber} IS NOT NULL`),
    check("orders_order_number_check", sql`${t.orderNumber} > 0`),
    check("orders_origin_check", sql`${t.origin} IN ('system', 'imported')`),
    check("orders_payment_status_check", sql`${t.paymentStatus} IN ('unpaid', 'paid')`),
    check("orders_delivery_status_check", sql`${t.deliveryStatus} IN ('not_shipped', 'shipped', 'received')`),
    check("orders_loss_kop_check", sql`${t.lossKop} IS NULL OR ${t.lossKop} >= 0`),
    check("orders_sale_amount_kop_check", sql`${t.saleAmountKop} >= 0`),
    check("orders_tax_exempt_check", sql`${t.taxExempt} IN (0, 1)`),
    check("orders_tax_coeff_hundredths_check", sql`${t.taxCoeffHundredths} BETWEEN 1 AND 100`),
    check("orders_price_per_gram_kop_check", sql`${t.pricePerGramKop} >= 0`),
    check("orders_print_weight_dg_check", sql`${t.printWeightDg} >= 0`),
    check("orders_print_cost_kop_check", sql`${t.printCostKop} >= 0`),
    check("orders_cost_kop_check", sql`${t.costKop} >= 0`),
    check("orders_payout_kop_check", sql`${t.payoutKop} >= 0`),
  ],
);

export const orderItems = sqliteTable(
  "order_items",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    componentId: text("component_id")
      .notNull()
      .references(() => components.id),
    quantity: integer("quantity").notNull(),
  },
  (t) => [
    uniqueIndex("order_items_order_id_component_id_unique").on(t.orderId, t.componentId),
    index("idx_order_items_component_id").on(t.componentId),
    check("order_items_quantity_check", sql`${t.quantity} > 0`),
  ],
);
