DROP INDEX IF EXISTS `idx_preset_items_component_id`;
--> statement-breakpoint
DROP INDEX IF EXISTS `preset_items_preset_id_component_id_unique`;
--> statement-breakpoint
DROP TABLE IF EXISTS `preset_items`;
--> statement-breakpoint
DROP INDEX IF EXISTS `uq_presets_active_name`;
--> statement-breakpoint
DROP TABLE IF EXISTS `presets`;
--> statement-breakpoint
DROP INDEX IF EXISTS `idx_batches_store_id`;
--> statement-breakpoint
DROP INDEX IF EXISTS `idx_batches_component_fifo`;
--> statement-breakpoint
DROP TABLE IF EXISTS `batches`;
--> statement-breakpoint
DROP INDEX IF EXISTS `uq_stores_active_name`;
--> statement-breakpoint
DROP TABLE IF EXISTS `stores`;
--> statement-breakpoint
DROP INDEX IF EXISTS `uq_components_active_name`;
--> statement-breakpoint
DROP TABLE IF EXISTS `components`;
