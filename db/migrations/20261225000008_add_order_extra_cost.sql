-- migrate:up
-- Extra spending of one order that is not in the stock; part of its cost.
ALTER TABLE orders
  ADD COLUMN extra_cost DECIMAL(12, 2) NOT NULL DEFAULT 0 AFTER owner_fee_per_kit,
  ADD CONSTRAINT chk_orders_extra_cost CHECK (extra_cost >= 0);

-- migrate:down
ALTER TABLE orders DROP CHECK chk_orders_extra_cost, DROP COLUMN extra_cost;
