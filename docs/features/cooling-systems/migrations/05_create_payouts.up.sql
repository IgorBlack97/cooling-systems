-- Staged by /sdd:data-model (cooling-systems). Module: payouts. Depends on 03 (orders).
CREATE TABLE IF NOT EXISTS `payouts` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`due_kop` integer NOT NULL,
	`given_kop` integer DEFAULT 0 NOT NULL,
	`is_given` integer DEFAULT 0 NOT NULL,
	`given_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT `payouts_due_kop_check` CHECK (`due_kop` >= 0),
	CONSTRAINT `payouts_given_kop_check` CHECK (`given_kop` >= 0),
	CONSTRAINT `payouts_is_given_check` CHECK (`is_given` IN (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `payouts_order_id_unique` ON `payouts` (`order_id`);
