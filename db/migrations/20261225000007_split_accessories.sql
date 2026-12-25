-- migrate:up
-- Accessories become two kinds of their own. Nothing tells a plug from an extension cord in an
-- old accessory row, so the migration fails on such rows instead of guessing.
ALTER TABLE batches
  MODIFY kind ENUM('cooler', 'control_board', 'power_supply', 'plug', 'extension_cord') NOT NULL;
ALTER TABLE order_parts
  MODIFY kind ENUM('cooler', 'control_board', 'power_supply', 'plug', 'extension_cord') NOT NULL;
ALTER TABLE order_presets
  ADD COLUMN plug_count INT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN extension_cord_count INT UNSIGNED NOT NULL DEFAULT 0,
  DROP COLUMN accessory_count;

-- migrate:down
ALTER TABLE batches
  MODIFY kind ENUM('cooler', 'control_board', 'power_supply', 'plug', 'extension_cord', 'accessory') NOT NULL;
UPDATE batches SET kind = 'accessory' WHERE kind IN ('plug', 'extension_cord');
ALTER TABLE batches
  MODIFY kind ENUM('cooler', 'control_board', 'power_supply', 'accessory') NOT NULL;
ALTER TABLE order_parts
  MODIFY kind ENUM('cooler', 'control_board', 'power_supply', 'plug', 'extension_cord', 'accessory') NOT NULL;
UPDATE order_parts SET kind = 'accessory' WHERE kind IN ('plug', 'extension_cord');
ALTER TABLE order_parts
  MODIFY kind ENUM('cooler', 'control_board', 'power_supply', 'accessory') NOT NULL;
ALTER TABLE order_presets ADD COLUMN accessory_count INT UNSIGNED NOT NULL DEFAULT 0;
UPDATE order_presets SET accessory_count = plug_count + extension_cord_count;
ALTER TABLE order_presets DROP COLUMN plug_count, DROP COLUMN extension_cord_count;
