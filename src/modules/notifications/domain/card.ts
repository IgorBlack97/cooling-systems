import type { CardOrder } from "@/modules/orders";

// What is remembered about the card of one order (data-model, notification_cards).
export type Card = {
  orderId: number;
  messageId: number | null;
  sentText: string | null;
  unconfirmed: boolean;
  failedSince: Date | null;
  retryAt: Date | null;
  error: string | null;
  lostAt: Date | null;
  triedOrderUpdatedAt: Date | null;
  warningDismissedAt: Date | null;
};

// "send" and "edit" go to Telegram; "forget" and "settle" only tidy the database.
export type Action =
  | { kind: "send"; order: CardOrder; text: string; silent: boolean }
  | { kind: "edit"; order: CardOrder; text: string; messageId: number }
  | { kind: "forget"; orderId: number }
  | { kind: "settle"; orderId: number };
