-- migrate:up
-- Everything here is for one kit. Orders copy the values and keep no link to the preset.
CREATE TABLE IF NOT EXISTS order_presets (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name                VARCHAR(255)    NOT NULL,
  weight_grams        DECIMAL(10, 2)  NOT NULL,
  cooler_count        INT UNSIGNED    NOT NULL,
  control_board_count INT UNSIGNED    NOT NULL,
  power_supply_count  INT UNSIGNED    NOT NULL,
  accessory_count     INT UNSIGNED    NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT chk_order_presets_weight_grams CHECK (weight_grams >= 0)
);

-- migrate:down
DROP TABLE IF EXISTS order_presets;
