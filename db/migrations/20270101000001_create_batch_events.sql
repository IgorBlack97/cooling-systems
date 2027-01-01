-- migrate:up
-- What happened to a batch, when and by whom. Rows are only added; they go with their batch.
-- `order_id` and `quantity` tell which order took or gave back how many units.
CREATE TABLE IF NOT EXISTS batch_events (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  batch_id   BIGINT UNSIGNED NOT NULL,
  kind       ENUM('created', 'edited', 'written_off', 'restored', 'taken', 'returned') NOT NULL,
  actor      VARCHAR(255)    NULL,
  quantity   INT             NULL,
  order_id   BIGINT UNSIGNED NULL,
  changes    JSON            NULL,
  created_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_batch_events_batch (batch_id, id),
  CONSTRAINT fk_batch_events_batch FOREIGN KEY (batch_id) REFERENCES batches (id) ON DELETE CASCADE,
  CONSTRAINT fk_batch_events_order FOREIGN KEY (order_id) REFERENCES orders (id)
);

-- migrate:down
DROP TABLE IF EXISTS batch_events;
