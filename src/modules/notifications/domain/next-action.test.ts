import { expect, test } from "vitest";
import type { CardOrder } from "@/modules/orders";
import type { Card } from "./card";
import { cardText } from "./card-text";
import { nextAction, waitingOrderIds } from "./next-action";

const NOW = new Date("2026-12-10T12:00:00Z");
const CHANGED = new Date("2026-12-10T11:00:00Z");

function order(id: number, values: Partial<CardOrder> = {}): CardOrder {
  return { id, status: "accepted", ttn: "TEST-0001", kitName: null, paidAt: null, deletedAt: null, updatedAt: CHANGED, ...values };
}

// A card that already shows the order as it is.
function card(shown: CardOrder, values: Partial<Card> = {}): Card {
  return {
    orderId: shown.id,
    messageId: 100 + shown.id,
    sentText: cardText(shown),
    unconfirmed: false,
    failedSince: null,
    retryAt: null,
    error: null,
    lostAt: null,
    triedOrderUpdatedAt: null,
    warningDismissedAt: null,
    ...values,
  };
}

const next = (orders: CardOrder[], cards: Card[] = [], quietUpTo = 0) => nextAction(orders, cards, quietUpTo, NOW);

test("has nothing to do when every card shows its order", () => {
  expect(next([order(1)], [card(order(1))])).toBeNull();
});

test("sends a new order with sound before any edit or quiet card (AC-01b)", () => {
  const changed = order(1, { ttn: "TEST-0002" });

  expect(next([changed, order(2), order(3)], [card(order(1))], 2)).toEqual({
    kind: "send",
    order: order(3),
    text: cardText(order(3)),
    silent: false,
  });
});

test("edits a changed card before filling in the quiet ones", () => {
  const changed = order(2, { status: "shipped" });

  expect(next([order(1), changed], [card(order(2))], 2)).toEqual({
    kind: "edit",
    order: changed,
    text: cardText(changed),
    messageId: 102,
  });
});

test("sends the quiet cards from the oldest to the newest (AC-07)", () => {
  expect(next([order(1), order(2)], [], 2)).toMatchObject({ kind: "send", order: { id: 1 }, silent: true });
});

test("sends nothing for an order that went back to what its card says (AC-04)", () => {
  expect(next([order(1, { updatedAt: NOW })], [card(order(1))])).toBeNull();
});

test("edits an unconfirmed card even when the text is the same (AC-04)", () => {
  expect(next([order(1)], [card(order(1), { unconfirmed: true })])).toMatchObject({ kind: "edit" });
});

test("skips a postponed card and goes on with the others (AC-09)", () => {
  const later = new Date(NOW.getTime() + 1000);
  const refused = card(order(1), { messageId: null, sentText: null, retryAt: later });

  expect(next([order(1), order(2)], [refused])).toMatchObject({ kind: "send", order: { id: 2 } });
  expect(next([order(1)], [{ ...refused, retryAt: NOW }])).toMatchObject({ kind: "send", order: { id: 1 } });
});

test("leaves a lost card alone until its order changes (AC-11)", () => {
  const changed = order(1, { ttn: "TEST-0002" });
  const lost = card(order(1), { lostAt: CHANGED, triedOrderUpdatedAt: CHANGED });

  expect(next([changed], [lost])).toBeNull();
});

test("tries a lost card again after any later change, even with the same text (AC-11)", () => {
  const lost = card(order(1), { lostAt: CHANGED, triedOrderUpdatedAt: CHANGED });

  expect(next([order(1, { updatedAt: NOW })], [lost])).toMatchObject({ kind: "edit", messageId: 101 });
});

test("marks the card of a deleted order (AC-05)", () => {
  const deleted = order(1, { deletedAt: NOW });

  expect(next([deleted], [card(order(1))])).toMatchObject({ kind: "edit", text: cardText(deleted) });
});

test("sends no card for an order deleted before its first one (AC-06)", () => {
  const deleted = order(1, { deletedAt: NOW });
  const row = card(order(1), { messageId: null, sentText: null, failedSince: CHANGED });

  expect(next([deleted])).toBeNull();
  expect(next([deleted], [row])).toEqual({ kind: "forget", orderId: 1 });
});

test("sends a cancelled order that has no card yet, saying so (AC-06)", () => {
  expect(next([order(1, { status: "cancelled" })])).toMatchObject({
    kind: "send",
    text: expect.stringContaining("Скасоване"),
  });
});

test("clears the lag of a card that no longer needs an edit", () => {
  expect(next([order(1)], [card(order(1), { failedSince: CHANGED, error: "timeout" })])).toEqual({
    kind: "settle",
    orderId: 1,
  });
});

test("counts the orders whose cards wait for a request, without the lost ones (AC-10)", () => {
  const orders = [order(1), order(2, { ttn: "TEST-0002" }), order(3), order(4, { updatedAt: NOW }), order(5, { deletedAt: NOW })];
  const cards = [
    card(order(1)),
    card(order(2)),
    card(order(4), { lostAt: CHANGED, triedOrderUpdatedAt: CHANGED }),
  ];

  expect(waitingOrderIds(orders, cards)).toEqual([2, 3]);
});
