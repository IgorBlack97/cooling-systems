-- migrate:up
-- Orders saved before the history get the events whose time is known. Who did it is not known.
INSERT INTO order_events (order_id, kind, created_at)
SELECT known.order_id, known.kind, known.happened_at
FROM (
  SELECT id AS order_id, 'created' AS kind, created_at AS happened_at, 1 AS place FROM orders
  UNION ALL
  SELECT id, 'paid', paid_at, 2 FROM orders WHERE paid_at IS NOT NULL
  UNION ALL
  SELECT id, 'deleted', deleted_at, 3 FROM orders WHERE deleted_at IS NOT NULL
) AS known
WHERE NOT EXISTS (SELECT 1 FROM order_events AS event WHERE event.order_id = known.order_id)
ORDER BY known.happened_at, known.place, known.order_id;

-- migrate:down
-- The rows go with the table, in the migration that creates it: real history may stand beside them by now.
SELECT 1;
