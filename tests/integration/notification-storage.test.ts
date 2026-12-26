import { afterAll, beforeEach, expect, test } from "vitest";
import {
  dismissWarning,
  forgetAllCards,
  listCards,
  markUnconfirmed,
  recordLag,
  recordLost,
  recordRefusal,
  recordSuccess,
  removeUnsentCard,
  settleCard,
} from "@/modules/notifications/data/cards";
import { getSender, saveQuietBorder, saveSenderState } from "@/modules/notifications/data/sender";
import { getPool } from "@/shared/db";
import { makeCard, makeOrder, resetDatabase } from "./fixtures";

beforeEach(resetDatabase);
afterAll(async () => {
  await getPool().end();
});

const at = (time: string) => new Date(`2026-12-10T${time}Z`);
const NOTHING = {
  messageId: null,
  sentText: null,
  unconfirmed: false,
  failedSince: null,
  retryAt: null,
  error: null,
  lostAt: null,
  triedOrderUpdatedAt: null,
  warningDismissedAt: null,
};

test("a success stores the card, clears every failure and remembers the group", async () => {
  const id = await makeOrder();
  await makeCard(id, {
    unconfirmed: true,
    failed_since: at("10:00:00"),
    retry_at: at("10:01:00"),
    error: "x",
    lost_at: at("10:00:00"),
    warning_dismissed_at: at("10:00:00"),
  });

  await recordSuccess(id, 7, "Text", "-100000");

  expect(await listCards()).toEqual([{ ...NOTHING, orderId: id, messageId: 7, sentText: "Text" }]);
  expect((await getSender()).chatId).toBe("-100000");
});

test("a success creates the row of a first card", async () => {
  const id = await makeOrder();

  await recordSuccess(id, 7, "Text", "-100000");

  expect(await listCards()).toMatchObject([{ orderId: id, messageId: 7 }]);
});

test("a refusal postpones one card and keeps the time of its first failure (AC-10)", async () => {
  const id = await makeOrder();

  await recordRefusal(id, "first", at("10:00:00"), at("10:01:00"));
  await recordRefusal(id, "second", at("10:05:00"), at("10:06:00"));

  expect(await listCards()).toEqual([
    { ...NOTHING, orderId: id, failedSince: at("10:00:00"), retryAt: at("10:06:00"), error: "second" },
  ]);
});

test("a general fault marks every waiting card as lagging, with or without a row (AC-10)", async () => {
  const known = await makeOrder();
  const unseen = await makeOrder();
  await makeCard(known, { message_id: 1, failed_since: at("09:00:00") });

  await recordLag([known, unseen], "no network", at("10:00:00"));
  await recordLag([], "nothing waits", at("10:00:00"));

  expect(await listCards()).toMatchObject([
    { orderId: known, messageId: 1, failedSince: at("09:00:00"), error: "no network" },
    { orderId: unseen, messageId: null, failedSince: at("10:00:00"), error: "no network" },
  ]);
});

test("an edit that has started is marked unconfirmed (AC-04)", async () => {
  const id = await makeOrder();
  await makeCard(id, { message_id: 1 });

  await markUnconfirmed(id);

  expect(await listCards()).toMatchObject([{ unconfirmed: true }]);
});

test("the mark before a first send creates the row (AC-04)", async () => {
  const id = await makeOrder();

  await markUnconfirmed(id);

  expect(await listCards()).toEqual([{ ...NOTHING, orderId: id, unconfirmed: true }]);
});

test("a lost card remembers the tried change and shows its warning again (AC-11)", async () => {
  const id = await makeOrder();
  await makeCard(id, {
    message_id: 1,
    unconfirmed: true,
    failed_since: at("09:00:00"),
    warning_dismissed_at: at("09:30:00"),
  });

  await recordLost(id, "gone", at("08:00:00"), at("10:00:00"));

  expect(await listCards()).toEqual([
    {
      ...NOTHING,
      orderId: id,
      messageId: 1,
      error: "gone",
      lostAt: at("10:00:00"),
      triedOrderUpdatedAt: at("08:00:00"),
    },
  ]);
});

test("only the warning of a lost card can be dismissed (AC-11)", async () => {
  const lost = await makeOrder();
  const fine = await makeOrder();
  await makeCard(lost, { message_id: 1, lost_at: at("09:00:00") });
  await makeCard(fine, { message_id: 2 });

  await dismissWarning(lost, at("10:00:00"));
  await dismissWarning(fine, at("10:00:00"));

  expect(await listCards()).toMatchObject([{ warningDismissedAt: at("10:00:00") }, { warningDismissedAt: null }]);
});

test("settling clears the lag and nothing else", async () => {
  const id = await makeOrder();
  await makeCard(id, { message_id: 1, sent_text: "Text", failed_since: at("09:00:00"), error: "x" });

  await settleCard(id);

  expect(await listCards()).toEqual([{ ...NOTHING, orderId: id, messageId: 1, sentText: "Text" }]);
});

test("removes a row only while its card was never accepted", async () => {
  const unsent = await makeOrder();
  const sent = await makeOrder();
  await makeCard(unsent);
  await makeCard(sent, { message_id: 2 });

  await removeUnsentCard(unsent);
  await removeUnsentCard(sent);

  expect(await listCards()).toMatchObject([{ orderId: sent }]);
});

test("forgets every card and the group when the group changes (AC-12c)", async () => {
  await recordSuccess(await makeOrder(), 1, "Text", "-100000");

  await forgetAllCards();

  expect(await listCards()).toEqual([]);
  expect((await getSender()).chatId).toBeNull();
});

test("reads and writes the state of the sender", async () => {
  expect(await getSender()).toEqual({ state: "off", error: null, quietUpToOrderId: 0, chatId: null });

  await saveSenderState("bad_settings", "Unauthorized");
  await saveQuietBorder(12);

  expect(await getSender()).toEqual({
    state: "bad_settings",
    error: "Unauthorized",
    quietUpToOrderId: 12,
    chatId: null,
  });
});
