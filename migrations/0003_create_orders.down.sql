DROP INDEX IF EXISTS `idx_order_items_component_id`;
--> statement-breakpoint
DROP INDEX IF EXISTS `order_items_order_id_component_id_unique`;
--> statement-breakpoint
DROP TABLE IF EXISTS `order_items`;
--> statement-breakpoint
DROP INDEX IF EXISTS `idx_orders_tracking_number`;
--> statement-breakpoint
DROP INDEX IF EXISTS `idx_orders_source_id`;
--> statement-breakpoint
DROP INDEX IF EXISTS `orders_order_number_unique`;
--> statement-breakpoint
DROP TABLE IF EXISTS `orders`;
--> statement-breakpoint
DROP TABLE IF EXISTS `settings`;
--> statement-breakpoint
DROP INDEX IF EXISTS `uq_order_sources_active_name`;
--> statement-breakpoint
DROP TABLE IF EXISTS `order_sources`;
