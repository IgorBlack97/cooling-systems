-- migrate:up
CREATE TABLE IF NOT EXISTS batches (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  kind         ENUM('cooler', 'control_board', 'power_supply', 'accessory') NOT NULL,
  name         VARCHAR(255)    NOT NULL,
  shop         VARCHAR(255)    NULL,
  quantity     INT UNSIGNED    NOT NULL,
  remaining    INT             NOT NULL,
  correction   INT             NOT NULL DEFAULT 0,
  price_mode   ENUM('total', 'unit') NOT NULL,
  price_amount DECIMAL(12, 2)  NOT NULL,
  created_at   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT chk_batches_quantity CHECK (quantity >= 1),
  CONSTRAINT chk_batches_remaining CHECK (remaining >= 0),
  CONSTRAINT chk_batches_price_amount CHECK (price_amount >= 0)
);

-- migrate:down
DROP TABLE IF EXISTS batches;
