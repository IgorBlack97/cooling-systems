import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const components = sqliteTable(
  "components",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    lowStockThreshold: integer("low_stock_threshold"),
    archivedAt: text("archived_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("uq_components_active_name").on(t.name).where(sql`${t.archivedAt} IS NULL`),
    check("components_low_stock_threshold_check", sql`${t.lowStockThreshold} IS NULL OR ${t.lowStockThreshold} >= 0`),
  ],
);

export const stores = sqliteTable(
  "stores",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    archivedAt: text("archived_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("uq_stores_active_name").on(t.name).where(sql`${t.archivedAt} IS NULL`)],
);

export const batches = sqliteTable(
  "batches",
  {
    id: text("id").primaryKey(),
    componentId: text("component_id")
      .notNull()
      .references(() => components.id),
    storeId: text("store_id").references(() => stores.id),
    purchaseDate: text("purchase_date").notNull(),
    initialQuantity: integer("initial_quantity").notNull(),
    unitPriceKop: integer("unit_price_kop").notNull(),
    consumedBeforeImport: integer("consumed_before_import").notNull().default(0),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    index("idx_batches_component_fifo").on(t.componentId, t.purchaseDate, t.id),
    index("idx_batches_store_id").on(t.storeId),
    check("batches_initial_quantity_check", sql`${t.initialQuantity} > 0`),
    check("batches_unit_price_kop_check", sql`${t.unitPriceKop} >= 0`),
    check(
      "batches_consumed_before_import_check",
      sql`${t.consumedBeforeImport} >= 0 AND ${t.consumedBeforeImport} <= ${t.initialQuantity}`,
    ),
  ],
);

export const presets = sqliteTable(
  "presets",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    archivedAt: text("archived_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("uq_presets_active_name").on(t.name).where(sql`${t.archivedAt} IS NULL`)],
);

export const presetItems = sqliteTable(
  "preset_items",
  {
    id: text("id").primaryKey(),
    presetId: text("preset_id")
      .notNull()
      .references(() => presets.id, { onDelete: "cascade" }),
    componentId: text("component_id")
      .notNull()
      .references(() => components.id),
    quantity: integer("quantity").notNull(),
  },
  (t) => [
    uniqueIndex("preset_items_preset_id_component_id_unique").on(t.presetId, t.componentId),
    index("idx_preset_items_component_id").on(t.componentId),
    check("preset_items_quantity_check", sql`${t.quantity} > 0`),
  ],
);

// `order_id` is a plain column on purpose: the FK to `orders` lives in the SQL migration only,
// so the inventory schema never imports the orders table (data-model Finding F-2, ADR-0009).
export const allocations = sqliteTable(
  "allocations",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id").notNull(),
    batchId: text("batch_id")
      .notNull()
      .references(() => batches.id),
    quantity: integer("quantity").notNull(),
    unitPriceKop: integer("unit_price_kop").notNull(),
    releasedAt: text("released_at"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    index("idx_allocations_batch_active").on(t.batchId, t.releasedAt),
    index("idx_allocations_order_id").on(t.orderId),
    check("allocations_quantity_check", sql`${t.quantity} > 0`),
    check("allocations_unit_price_kop_check", sql`${t.unitPriceKop} >= 0`),
  ],
);
