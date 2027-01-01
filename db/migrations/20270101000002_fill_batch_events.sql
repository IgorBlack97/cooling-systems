-- migrate:up
-- Batches saved before the history get the events whose time is known. Who did it is not known.
-- An order is taken to have held its present units since it was created.
INSERT INTO batch_events (batch_id, kind, quantity, order_id, created_at)
SELECT known.batch_id, known.kind, known.quantity, known.order_id, known.happened_at
FROM (
  SELECT id AS batch_id, 'created' AS kind, quantity, NULL AS order_id, created_at AS happened_at, 1 AS place
  FROM batches
  UNION ALL
  SELECT part.batch_id, 'taken', part.quantity, part.order_id, orders.created_at, 2
  FROM order_parts AS part JOIN orders ON orders.id = part.order_id JOIN batches ON batches.id = part.batch_id
  UNION ALL
  SELECT part.batch_id, 'returned', part.quantity, part.order_id, part.returned_at, 3
  FROM order_parts AS part JOIN batches ON batches.id = part.batch_id
  WHERE part.returned_at IS NOT NULL
  UNION ALL
  SELECT id, 'written_off', remaining, NULL, written_off_at, 4 FROM batches WHERE written_off_at IS NOT NULL
) AS known
WHERE NOT EXISTS (SELECT 1 FROM batch_events AS event WHERE event.batch_id = known.batch_id)
ORDER BY known.happened_at, known.place, known.order_id;

-- migrate:down
-- The rows go with the table, in the migration that creates it: real history may stand beside them by now.
SELECT 1;
