-- Staged by /sdd:data-model (cooling-systems). Module: orders.
-- Tables: order_sources, settings, orders, order_items. Depends on 02 (components).
CREATE TABLE IF NOT EXISTS `order_sources` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`archived_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `uq_order_sources_active_name` ON `order_sources` (`name`) WHERE `archived_at` IS NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`tax_coeff_hundredths` integer NOT NULL,
	`price_per_gram_kop` integer NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `settings_singleton_check` CHECK (`id` = 1),
	CONSTRAINT `settings_tax_coeff_hundredths_check` CHECK (`tax_coeff_hundredths` BETWEEN 1 AND 100),
	CONSTRAINT `settings_price_per_gram_kop_check` CHECK (`price_per_gram_kop` >= 0)
);
--> statement-breakpoint
-- Bootstrap seed: defaults for new orders; the Owner changes them in settings (TBD-2).
INSERT INTO `settings` (`id`, `tax_coeff_hundredths`, `price_per_gram_kop`, `updated_at`)
VALUES (1, 93, 0, '2026-12-24T00:00:00.000Z')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`order_number` integer NOT NULL,
	`origin` text DEFAULT 'system' NOT NULL,
	`source_id` text NOT NULL,
	`customer_name` text,
	`tracking_number` text,
	`payment_status` text DEFAULT 'unpaid' NOT NULL,
	`delivery_status` text DEFAULT 'not_shipped' NOT NULL,
	`cancelled_at` text,
	`loss_kop` integer,
	`sale_amount_kop` integer NOT NULL,
	`tax_exempt` integer DEFAULT 0 NOT NULL,
	`tax_coeff_hundredths` integer NOT NULL,
	`price_per_gram_kop` integer NOT NULL,
	`print_weight_dg` integer NOT NULL,
	`print_cost_kop` integer NOT NULL,
	`cost_kop` integer NOT NULL,
	`net_profit_kop` integer NOT NULL,
	`payout_kop` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`source_id`) REFERENCES `order_sources`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT `orders_order_number_check` CHECK (`order_number` > 0),
	CONSTRAINT `orders_origin_check` CHECK (`origin` IN ('system', 'imported')),
	CONSTRAINT `orders_payment_status_check` CHECK (`payment_status` IN ('unpaid', 'paid')),
	CONSTRAINT `orders_delivery_status_check` CHECK (`delivery_status` IN ('not_shipped', 'shipped', 'received')),
	CONSTRAINT `orders_loss_kop_check` CHECK (`loss_kop` IS NULL OR `loss_kop` >= 0),
	CONSTRAINT `orders_sale_amount_kop_check` CHECK (`sale_amount_kop` >= 0),
	CONSTRAINT `orders_tax_exempt_check` CHECK (`tax_exempt` IN (0, 1)),
	CONSTRAINT `orders_tax_coeff_hundredths_check` CHECK (`tax_coeff_hundredths` BETWEEN 1 AND 100),
	CONSTRAINT `orders_price_per_gram_kop_check` CHECK (`price_per_gram_kop` >= 0),
	CONSTRAINT `orders_print_weight_dg_check` CHECK (`print_weight_dg` >= 0),
	CONSTRAINT `orders_print_cost_kop_check` CHECK (`print_cost_kop` >= 0),
	CONSTRAINT `orders_cost_kop_check` CHECK (`cost_kop` >= 0),
	CONSTRAINT `orders_payout_kop_check` CHECK (`payout_kop` >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `orders_order_number_unique` ON `orders` (`order_number`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_orders_source_id` ON `orders` (`source_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_orders_tracking_number` ON `orders` (`tracking_number`) WHERE `tracking_number` IS NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `order_items` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`component_id` text NOT NULL,
	`quantity` integer NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`component_id`) REFERENCES `components`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT `order_items_quantity_check` CHECK (`quantity` > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `order_items_order_id_component_id_unique` ON `order_items` (`order_id`, `component_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_order_items_component_id` ON `order_items` (`component_id`);
