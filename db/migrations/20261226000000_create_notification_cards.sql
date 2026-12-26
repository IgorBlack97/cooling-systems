-- migrate:up
-- One row per order that the sender has tried to show in the Telegram group.
CREATE TABLE IF NOT EXISTS notification_cards (
  id                     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id               BIGINT UNSIGNED NOT NULL,
  message_id             BIGINT UNSIGNED NULL,
  sent_text              VARCHAR(1024)   NULL,
  unconfirmed            BOOLEAN         NOT NULL DEFAULT FALSE,
  failed_since           DATETIME        NULL,
  retry_at               DATETIME        NULL,
  error                  VARCHAR(255)    NULL,
  lost_at                DATETIME        NULL,
  tried_order_updated_at DATETIME        NULL,
  warning_dismissed_at   DATETIME        NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_notification_cards_order (order_id),
  CONSTRAINT fk_notification_cards_order FOREIGN KEY (order_id) REFERENCES orders (id)
);

-- migrate:down
DROP TABLE IF EXISTS notification_cards;
