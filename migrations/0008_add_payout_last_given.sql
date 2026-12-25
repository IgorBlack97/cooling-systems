ALTER TABLE `payouts` ADD `last_given_kop` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
-- Rows already marked as given: the whole given amount counts as the last mark, so it can still be undone (AC-70).
UPDATE `payouts` SET `last_given_kop` = `given_kop` WHERE `is_given` = 1;
