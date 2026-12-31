-- migrate:up
-- What was done to an order, when and by whom. Rows are only added, never changed.
-- `actor` is the name of the user at that moment; NULL where there is no login or it was not recorded.
CREATE TABLE IF NOT EXISTS order_events (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id   BIGINT UNSIGNED NOT NULL,
  kind       ENUM('created', 'edited', 'status', 'paid', 'unpaid', 'cancelled', 'deleted') NOT NULL,
  actor      VARCHAR(255)    NULL,
  changes    JSON            NULL,
  created_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_order_events_order (order_id, id),
  CONSTRAINT fk_order_events_order FOREIGN KEY (order_id) REFERENCES orders (id)
);

-- migrate:down
DROP TABLE IF EXISTS order_events;
