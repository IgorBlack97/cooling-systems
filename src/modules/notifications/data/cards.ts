import type { RowDataPacket } from "mysql2";
import { getPool, withTransaction } from "@/shared/db";
import type { Card } from "../domain/card";

export async function listCards(): Promise<Card[]> {
  const [rows] = await getPool().execute<RowDataPacket[]>(
    `SELECT order_id AS orderId, message_id AS messageId, sent_text AS sentText, unconfirmed,
       failed_since AS failedSince, retry_at AS retryAt, error, lost_at AS lostAt,
       tried_order_updated_at AS triedOrderUpdatedAt, warning_dismissed_at AS warningDismissedAt
     FROM notification_cards ORDER BY order_id`,
  );
  return rows.map((row) => ({ ...row, unconfirmed: Boolean(row.unconfirmed) }) as Card);
}

// Telegram accepted the text, so nothing about an earlier failure holds any more.
export async function recordSuccess(orderId: number, messageId: number, text: string, chatId: string) {
  await withTransaction(async (connection) => {
    await connection.execute(
      `INSERT INTO notification_cards (order_id, message_id, sent_text) VALUES (?, ?, ?) AS sent
       ON DUPLICATE KEY UPDATE message_id = sent.message_id, sent_text = sent.sent_text, unconfirmed = FALSE,
         failed_since = NULL, retry_at = NULL, error = NULL, lost_at = NULL, warning_dismissed_at = NULL`,
      [orderId, messageId, text],
    );
    await connection.execute("UPDATE notification_sender SET chat_id = ? WHERE id = 1", [chatId]);
  });
}

export async function markUnconfirmed(orderId: number) {
  await getPool().execute(
    "INSERT INTO notification_cards (order_id, unconfirmed) VALUES (?, TRUE) ON DUPLICATE KEY UPDATE unconfirmed = TRUE",
    [orderId],
  );
}

// Telegram refused this card alone: only this one waits.
export async function recordRefusal(orderId: number, reason: string, now: Date, retryAt: Date) {
  await getPool().execute(
    `INSERT INTO notification_cards (order_id, failed_since, retry_at, error) VALUES (?, ?, ?, ?) AS refused
     ON DUPLICATE KEY UPDATE failed_since = COALESCE(notification_cards.failed_since, refused.failed_since),
       retry_at = refused.retry_at, error = refused.error`,
    [orderId, now, retryAt, reason],
  );
}

// A fault that stops every request: all the waiting cards lag, not only the one that was tried.
export async function recordLag(orderIds: number[], reason: string, now: Date) {
  if (!orderIds.length) return;
  await getPool().query(
    `INSERT INTO notification_cards (order_id, failed_since, error) VALUES ? AS waiting
     ON DUPLICATE KEY UPDATE failed_since = COALESCE(notification_cards.failed_since, waiting.failed_since),
       error = waiting.error`,
    [orderIds.map((orderId) => [orderId, now, reason])],
  );
}

// A lost card is not "lagging": it gets its own warning, shown again after each failed try.
export async function recordLost(orderId: number, reason: string, orderUpdatedAt: Date, now: Date) {
  await getPool().execute(
    `UPDATE notification_cards SET lost_at = ?, tried_order_updated_at = ?, error = ?, unconfirmed = FALSE,
       failed_since = NULL, retry_at = NULL, warning_dismissed_at = NULL
     WHERE order_id = ?`,
    [now, orderUpdatedAt, reason, orderId],
  );
}

export async function settleCard(orderId: number) {
  await getPool().execute(
    "UPDATE notification_cards SET failed_since = NULL, retry_at = NULL, error = NULL WHERE order_id = ?",
    [orderId],
  );
}

export async function removeUnsentCard(orderId: number) {
  await getPool().execute("DELETE FROM notification_cards WHERE order_id = ? AND message_id IS NULL", [orderId]);
}

// Another group has accepted none of the cards yet.
export async function forgetAllCards() {
  await withTransaction(async (connection) => {
    await connection.execute("DELETE FROM notification_cards");
    await connection.execute("UPDATE notification_sender SET chat_id = NULL WHERE id = 1");
  });
}

export async function dismissWarning(orderId: number, now: Date) {
  await getPool().execute(
    "UPDATE notification_cards SET warning_dismissed_at = ? WHERE order_id = ? AND lost_at IS NOT NULL",
    [now, orderId],
  );
}
