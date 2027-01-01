-- migrate:up
-- The parcels a batch travels in: an array of tracking numbers as they were typed.
ALTER TABLE batches ADD COLUMN tracking_numbers JSON NOT NULL DEFAULT (JSON_ARRAY()) AFTER shop;

-- migrate:down
ALTER TABLE batches DROP COLUMN tracking_numbers;
