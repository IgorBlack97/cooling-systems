-- A single row with id = 1.
CREATE TABLE IF NOT EXISTS notification_sender (
  id                   BIGINT UNSIGNED NOT NULL,
  state                ENUM('off', 'on', 'bad_settings', 'group_unavailable') NOT NULL DEFAULT 'off',
  error                VARCHAR(255)    NULL,
  quiet_up_to_order_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
  chat_id              VARCHAR(64)     NULL,
  PRIMARY KEY (id),
  CONSTRAINT chk_notification_sender_single_row CHECK (id = 1)
);
