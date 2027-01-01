-- migrate:up
-- When the units of the batch arrived. NULL: paid for and still on the way, so not in the stock yet.
-- `created_at` stays the day of the purchase. Every batch saved before was already in the stock.
ALTER TABLE batches ADD COLUMN received_at DATETIME NULL AFTER price_amount;
UPDATE batches SET received_at = created_at, updated_at = updated_at;

-- migrate:down
ALTER TABLE batches DROP COLUMN received_at;
