import { expect, test } from "vitest";
import { classifyReply } from "./telegram-reply";

const refusal = (error_code: number, description: string, parameters?: object) =>
  classifyReply(error_code, { ok: false, error_code, description, parameters });

test("takes the message number of an accepted message", () => {
  expect(classifyReply(200, { ok: true, result: { message_id: 7 } })).toEqual({ kind: "ok", messageId: 7 });
});

test("accepts a reply that has no message, as getChat does", () => {
  expect(classifyReply(200, { ok: true, result: { id: -100 } })).toEqual({ kind: "ok", messageId: null });
});

test("treats an edit that changes nothing as success (AC-04)", () => {
  expect(refusal(400, "Bad Request: message is not modified: ...")).toEqual({ kind: "ok", messageId: null });
});

test.each(["Bad Request: message to edit not found", "Bad Request: message can't be edited"])(
  "blames only the card on '%s' (AC-11)",
  (description) => {
    expect(refusal(400, description)).toEqual({ kind: "card_refused", reason: description });
  },
);

test.each([
  [401, "Unauthorized"],
  [404, "Not Found"],
  [400, "Bad Request: chat not found"],
])("blames the settings on %i %s (AC-12)", (code, description) => {
  expect(refusal(code, description)).toEqual({ kind: "bad_settings", reason: description });
});

test.each([
  [403, "Forbidden: bot was kicked from the supergroup chat", undefined],
  [400, "Bad Request: group chat was upgraded to a supergroup chat", { migrate_to_chat_id: -1001 }],
  [400, "Bad Request: not enough rights to send text messages to the chat", undefined],
  [400, "Bad Request: have no rights to send a message", undefined],
])("blames the whole group on %i %s (AC-11b)", (code, description, parameters) => {
  expect(refusal(code, description, parameters)).toEqual({ kind: "group_unavailable", reason: description });
});

test("waits as long as Telegram asks when there are too many requests", () => {
  expect(refusal(429, "Too Many Requests: retry after 17", { retry_after: 17 })).toEqual({
    kind: "temporary",
    reason: "Too Many Requests: retry after 17",
    retryAfter: 17,
  });
});

test("calls a server fault temporary", () => {
  expect(refusal(502, "Bad Gateway")).toEqual({ kind: "temporary", reason: "Bad Gateway" });
});

test("calls a reply that is not from the Bot API temporary", () => {
  expect(classifyReply(200, null)).toEqual({ kind: "temporary", reason: "незрозуміла відповідь Telegram (200)" });
});

test("blames only the card for any other refusal (AC-09)", () => {
  expect(refusal(400, "Bad Request: message is too long")).toEqual({
    kind: "card_refused",
    reason: "Bad Request: message is too long",
  });
});
