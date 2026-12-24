-- Staged by /sdd:data-model (cooling-systems). Module: inventory. Depends on 02 (batches) and 03 (orders).
-- allocations.order_id references orders: the FK lives here in SQL, the Drizzle column is a plain text (Finding F-2).
CREATE TABLE IF NOT EXISTS `allocations` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`batch_id` text NOT NULL,
	`quantity` integer NOT NULL,
	`unit_price_kop` integer NOT NULL,
	`released_at` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`batch_id`) REFERENCES `batches`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT `allocations_quantity_check` CHECK (`quantity` > 0),
	CONSTRAINT `allocations_unit_price_kop_check` CHECK (`unit_price_kop` >= 0)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_allocations_batch_active` ON `allocations` (`batch_id`, `released_at`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_allocations_order_id` ON `allocations` (`order_id`);
