-- migrate:up
-- When the owner wrote the batch off: its units stay recorded but are no longer part of the stock.
ALTER TABLE batches ADD COLUMN written_off_at DATETIME NULL AFTER price_amount;

-- migrate:down
ALTER TABLE batches DROP COLUMN written_off_at;
