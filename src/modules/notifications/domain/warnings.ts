import type { Card } from "./card";
import type { SenderState } from "./startup";

// A card that fails for longer than this is lagging; a mere queue never is.
const LAG_MS = 15 * 60_000;

export type Warnings = {
  // Nothing can be sent at all.
  sender: { state: "bad_settings" | "group_unavailable"; error: string | null } | null;
  lagging: { count: number; reason: string | null } | null;
  // Orders whose cards can no longer be edited.
  lost: number[];
};

export function warnings(sender: { state: SenderState; error: string | null }, cards: Card[], now: Date): Warnings {
  const { state, error } = sender;
  if (state === "off") return { sender: null, lagging: null, lost: [] };

  const lagging = cards
    .filter((card) => !card.lostAt && card.failedSince && now.getTime() - card.failedSince.getTime() > LAG_MS)
    .sort((a, b) => a.failedSince!.getTime() - b.failedSince!.getTime());

  return {
    sender: state === "on" ? null : { state, error },
    lagging: lagging.length ? { count: lagging.length, reason: lagging[0].error } : null,
    lost: cards.filter((card) => card.lostAt && !card.warningDismissedAt).map((card) => card.orderId),
  };
}
