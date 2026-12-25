-- migrate:up
-- "In progress" becomes "accepted", and "shipped" comes between it and "done".
ALTER TABLE orders
  MODIFY status ENUM('in_progress', 'accepted', 'shipped', 'done', 'cancelled') NOT NULL DEFAULT 'accepted';
UPDATE orders SET status = 'accepted', updated_at = updated_at WHERE status = 'in_progress';
ALTER TABLE orders
  MODIFY status ENUM('accepted', 'shipped', 'done', 'cancelled') NOT NULL DEFAULT 'accepted';

-- migrate:down
-- A shipped order goes back to "in progress": the old list has nothing closer.
ALTER TABLE orders
  MODIFY status ENUM('in_progress', 'accepted', 'shipped', 'done', 'cancelled') NOT NULL DEFAULT 'in_progress';
UPDATE orders SET status = 'in_progress', updated_at = updated_at WHERE status IN ('accepted', 'shipped');
ALTER TABLE orders
  MODIFY status ENUM('in_progress', 'done', 'cancelled') NOT NULL DEFAULT 'in_progress';
