-- migrate:up
-- The sender starts switched off.
INSERT IGNORE INTO notification_sender (id) VALUES (1);

-- migrate:down
DELETE FROM notification_sender WHERE id = 1;
