export type SenderState = "off" | "on" | "bad_settings" | "group_unavailable";

export type StartPlan = {
  state: SenderState;
  error: string | null;
  // The existing orders get their cards without sound.
  moveBorder: boolean;
  forgetCards: boolean;
};

// What a start of the CRM means for the sender, given its settings and what it remembers.
export function startup(
  token: string,
  chatId: string,
  stored: { state: SenderState; chatId: string | null; error?: string | null },
): StartPlan {
  const unchanged = { error: null, moveBorder: false, forgetCards: false };
  if (!token && !chatId) return { ...unchanged, state: "off" };
  if (!token || !chatId) {
    return { ...unchanged, state: "bad_settings", error: "заповнені не обидва налаштування Telegram" };
  }

  const forgetCards = stored.chatId !== null && stored.chatId !== chatId;
  // Switching on and fixing the settings are quiet; an ordinary restart or an outage is not.
  const moveBorder = forgetCards || stored.state === "off" || stored.state === "bad_settings";
  // A group that stopped accepting stays reported until Telegram accepts it again.
  const state = stored.state === "group_unavailable" && !forgetCards ? "group_unavailable" : "on";
  const error = state === "group_unavailable" ? (stored.error ?? null) : null;
  return { state, error, moveBorder, forgetCards };
}
