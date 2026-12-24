DROP INDEX IF EXISTS `idx_login_failures_login_failed_at`;
--> statement-breakpoint
DROP TABLE IF EXISTS `login_failures`;
--> statement-breakpoint
DROP INDEX IF EXISTS `idx_sessions_account_id`;
--> statement-breakpoint
DROP INDEX IF EXISTS `sessions_token_hash_unique`;
--> statement-breakpoint
DROP TABLE IF EXISTS `sessions`;
--> statement-breakpoint
DROP INDEX IF EXISTS `accounts_login_unique`;
--> statement-breakpoint
DROP TABLE IF EXISTS `accounts`;
