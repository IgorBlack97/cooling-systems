-- migrate:up
-- The owner moved to the CRM on 2027-01-01 and wrote the old leftovers off that day: they belong to 2026.
-- Write-offs made from 2027-01-02 on (Kyiv time) keep their date, however late this runs.
-- The event goes first: it is found by the date of the batch that the second statement changes.
UPDATE batch_events AS event
JOIN (
  SELECT MAX(written.id) AS id
  FROM batch_events AS written JOIN batches ON batches.id = written.batch_id
  WHERE written.kind = 'written_off' AND batches.written_off_at < '2027-01-01 22:00:00'
  GROUP BY written.batch_id
) AS latest ON latest.id = event.id
SET event.created_at = '2026-12-31 10:00:00';

-- `updated_at` stays: the batch itself did not change.
UPDATE batches SET written_off_at = '2026-12-31 10:00:00', updated_at = updated_at
WHERE written_off_at < '2027-01-01 22:00:00';

-- migrate:down
-- The days before the move are not kept, so there is nothing to put back.
SELECT 1;
