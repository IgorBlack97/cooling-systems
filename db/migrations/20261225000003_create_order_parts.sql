-- migrate:up
-- batch_id has no foreign key on purpose: a batch may be deleted once all its
-- parts are returned, while the order keeps its own copy of the batch data.
CREATE TABLE IF NOT EXISTS order_parts (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id       BIGINT UNSIGNED NOT NULL,
  batch_id       BIGINT UNSIGNED NOT NULL,
  kind           ENUM('cooler', 'control_board', 'power_supply', 'accessory') NOT NULL,
  name           VARCHAR(255)    NOT NULL,
  shop           VARCHAR(255)    NULL,
  price_mode     ENUM('total', 'unit') NOT NULL,
  price_amount   DECIMAL(12, 2)  NOT NULL,
  batch_quantity INT UNSIGNED    NOT NULL,
  quantity       INT UNSIGNED    NOT NULL,
  returned_at    DATETIME        NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_order_parts_order_batch (order_id, batch_id),
  KEY idx_order_parts_batch_returned (batch_id, returned_at),
  CONSTRAINT fk_order_parts_order FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT chk_order_parts_price_amount CHECK (price_amount >= 0),
  CONSTRAINT chk_order_parts_batch_quantity CHECK (batch_quantity >= 1),
  CONSTRAINT chk_order_parts_quantity CHECK (quantity >= 1)
);

-- migrate:down
DROP TABLE IF EXISTS order_parts;
