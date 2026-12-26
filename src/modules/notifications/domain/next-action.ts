import type { CardOrder } from "@/modules/orders";
import type { Action, Card } from "./card";
import { cardText } from "./card-text";

// Lower goes first: tidying costs no request, then new cards with sound, edits, and quiet new cards.
const RANK = { tidy: 0, loud: 1, edit: 2, quiet: 3 };

function actionFor(order: CardOrder, card: Card | undefined, quietUpToOrderId: number): Action | null {
  const messageId = card?.messageId ?? null;

  if (messageId === null) {
    // An order deleted before its first card never gets one.
    if (order.deletedAt) return card ? { kind: "forget", orderId: order.id } : null;
    return { kind: "send", order, text: cardText(order), silent: order.id <= quietUpToOrderId };
  }

  const text = cardText(order);
  const edit: Action = { kind: "edit", order, text, messageId };

  // A lost card is tried once per change of its order, whatever the text says.
  if (card!.lostAt) return order.updatedAt.getTime() === card!.triedOrderUpdatedAt?.getTime() ? null : edit;
  if (card!.unconfirmed || text !== card!.sentText) return edit;
  return card!.failedSince || card!.error ? { kind: "settle", orderId: order.id } : null;
}

function rank(action: Action) {
  if (action.kind === "edit") return RANK.edit;
  if (action.kind === "send") return action.silent ? RANK.quiet : RANK.loud;
  return RANK.tidy;
}

// Orders come from the oldest to the newest, so equal ranks keep that order.
export function nextAction(
  orders: CardOrder[],
  cards: Card[],
  quietUpToOrderId: number,
  now: Date,
): Action | null {
  const byOrder = new Map(cards.map((card) => [card.orderId, card]));
  let best: Action | null = null;

  for (const order of orders) {
    const card = byOrder.get(order.id);
    if (card?.retryAt && card.retryAt > now) continue;

    const action = actionFor(order, card, quietUpToOrderId);
    if (action && (!best || rank(action) < rank(best))) best = action;
  }
  return best;
}

// The orders that lag when Telegram cannot be reached. A lost card has a warning of its own.
export function waitingOrderIds(orders: CardOrder[], cards: Card[]): number[] {
  const byOrder = new Map(cards.map((card) => [card.orderId, card]));
  return orders
    .filter((order) => {
      const card = byOrder.get(order.id);
      const kind = actionFor(order, card, 0)?.kind;
      return !card?.lostAt && (kind === "send" || kind === "edit");
    })
    .map((order) => order.id);
}
