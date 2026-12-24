-- Staged by /sdd:data-model (cooling-systems). Module: inventory (without allocations, see 04).
-- Tables: components, stores, batches, presets, preset_items.
CREATE TABLE IF NOT EXISTS `components` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`low_stock_threshold` integer,
	`archived_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `components_low_stock_threshold_check` CHECK (`low_stock_threshold` IS NULL OR `low_stock_threshold` >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `uq_components_active_name` ON `components` (`name`) WHERE `archived_at` IS NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `stores` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`archived_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `uq_stores_active_name` ON `stores` (`name`) WHERE `archived_at` IS NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `batches` (
	`id` text PRIMARY KEY NOT NULL,
	`component_id` text NOT NULL,
	`store_id` text,
	`purchase_date` text NOT NULL,
	`initial_quantity` integer NOT NULL,
	`unit_price_kop` integer NOT NULL,
	`consumed_before_import` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`component_id`) REFERENCES `components`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT `batches_initial_quantity_check` CHECK (`initial_quantity` > 0),
	CONSTRAINT `batches_unit_price_kop_check` CHECK (`unit_price_kop` >= 0),
	CONSTRAINT `batches_consumed_before_import_check` CHECK (`consumed_before_import` >= 0 AND `consumed_before_import` <= `initial_quantity`)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_batches_component_fifo` ON `batches` (`component_id`, `purchase_date`, `id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_batches_store_id` ON `batches` (`store_id`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `presets` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`archived_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `uq_presets_active_name` ON `presets` (`name`) WHERE `archived_at` IS NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `preset_items` (
	`id` text PRIMARY KEY NOT NULL,
	`preset_id` text NOT NULL,
	`component_id` text NOT NULL,
	`quantity` integer NOT NULL,
	FOREIGN KEY (`preset_id`) REFERENCES `presets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`component_id`) REFERENCES `components`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT `preset_items_quantity_check` CHECK (`quantity` > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `preset_items_preset_id_component_id_unique` ON `preset_items` (`preset_id`, `component_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_preset_items_component_id` ON `preset_items` (`component_id`);
