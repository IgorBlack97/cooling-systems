// A failure that is not about one card.
export type Fault =
  | { kind: "temporary"; reason: string; retryAfter?: number }
  | { kind: "bad_settings"; reason: string }
  | { kind: "group_unavailable"; reason: string };

export type Reply =
  | { kind: "ok"; messageId: number | null }
  | Fault
  | { kind: "lost"; reason: string }
  | { kind: "card_refused"; reason: string };

type Body = {
  ok?: boolean;
  result?: { message_id?: number };
  error_code?: number;
  description?: string;
  parameters?: { retry_after?: number; migrate_to_chat_id?: number };
};

// The Bot API tells failures apart only by their wording, checked by the live test (T1).
const UNCHANGED = /message is not modified/i;
const LOST = /message to edit not found|message can't be edited/i;
const NO_CHAT = /chat not found/i;
const NO_RIGHTS = /not enough rights/i;

export function classifyReply(status: number, body: unknown): Reply {
  const { ok, result, error_code, description, parameters } = (body ?? {}) as Body;
  if (ok === true) return { kind: "ok", messageId: result?.message_id ?? null };
  if (ok !== false) return { kind: "temporary", reason: `незрозуміла відповідь Telegram (${status})` };

  const code = error_code ?? status;
  const reason = description ?? `помилка ${code}`;

  if (code === 429) return { kind: "temporary", reason, retryAfter: parameters?.retry_after };
  if (code === 401 || code === 404 || NO_CHAT.test(reason)) return { kind: "bad_settings", reason };
  if (code === 403 || parameters?.migrate_to_chat_id || NO_RIGHTS.test(reason)) {
    return { kind: "group_unavailable", reason };
  }
  if (code !== 400) return { kind: "temporary", reason };
  if (UNCHANGED.test(reason)) return { kind: "ok", messageId: null };
  return LOST.test(reason) ? { kind: "lost", reason } : { kind: "card_refused", reason };
}
