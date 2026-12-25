-- migrate:up
-- A single row with id = 1.
CREATE TABLE IF NOT EXISTS settings (
  id                BIGINT UNSIGNED NOT NULL,
  gram_price        DECIMAL(10, 4)  NOT NULL,
  tax_percent       DECIMAL(5, 2)   NOT NULL,
  owner_fee_per_kit DECIMAL(12, 2)  NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT chk_settings_single_row CHECK (id = 1),
  CONSTRAINT chk_settings_gram_price CHECK (gram_price >= 0),
  CONSTRAINT chk_settings_tax_percent CHECK (tax_percent BETWEEN 0 AND 100),
  CONSTRAINT chk_settings_owner_fee CHECK (owner_fee_per_kit >= 0)
);

-- migrate:down
DROP TABLE IF EXISTS settings;
