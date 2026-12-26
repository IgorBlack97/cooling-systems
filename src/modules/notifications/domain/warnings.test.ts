import { expect, test } from "vitest";
import type { Card } from "./card";
import { warnings } from "./warnings";

const NOW = new Date("2026-12-10T12:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);
const on = { state: "on", error: null } as const;
const NONE = { sender: null, lagging: null, lost: [] };

function card(orderId: number, values: Partial<Card> = {}): Card {
  return {
    orderId,
    messageId: 1,
    sentText: "Text",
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

test("warns of nothing while cards only wait for their turn", () => {
  expect(warnings(on, [card(1, { messageId: null }), card(2)], NOW)).toEqual(NONE);
});

test("counts the cards failing for more than 15 minutes, with the oldest reason (AC-10)", () => {
  const cards = [
    card(1, { failedSince: ago(16), error: "newer" }),
    card(2, { failedSince: ago(40), error: "oldest" }),
    card(3, { failedSince: ago(14), error: "too fresh" }),
  ];

  expect(warnings(on, cards, NOW)).toEqual({ ...NONE, lagging: { count: 2, reason: "oldest" } });
});

test("names the orders whose cards are lost until dismissed, apart from the lagging (AC-11)", () => {
  const cards = [
    card(1, { lostAt: ago(1), failedSince: ago(20) }),
    card(2, { lostAt: ago(1), warningDismissedAt: ago(1) }),
    card(3, { lostAt: ago(1) }),
  ];

  expect(warnings(on, cards, NOW)).toEqual({ ...NONE, lost: [1, 3] });
});

test.each(["bad_settings", "group_unavailable"] as const)("shows '%s' at once (AC-11b, AC-12)", (state) => {
  expect(warnings({ state, error: "why" }, [], NOW)).toEqual({ ...NONE, sender: { state, error: "why" } });
});

test("warns of nothing when the settings are absent, whatever the cards say (AC-12)", () => {
  const cards = [card(1, { lostAt: ago(1) }), card(2, { failedSince: ago(60), error: "x" })];

  expect(warnings({ state: "off", error: null }, cards, NOW)).toEqual(NONE);
});
