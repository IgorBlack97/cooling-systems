CREATE TABLE IF NOT EXISTS `login_locks` (
	`login` text PRIMARY KEY NOT NULL,
	`blocked_until` text NOT NULL
);
