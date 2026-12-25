-- migrate:up
-- Starting rates; the owner changes them on the settings screen.
INSERT IGNORE INTO settings (id, gram_price, tax_percent, owner_fee_per_kit)
VALUES (1, 0.60, 7.00, 100.00);

-- migrate:down
DELETE FROM settings WHERE id = 1;
