import { describe, expect, test } from "vitest";
import { startup } from "./startup";

const stored = { state: "on", chatId: "-100000" } as const;

test("switches off without both settings (AC-13)", () => {
  expect(startup("", "", stored)).toEqual({ state: "off", error: null, moveBorder: false, forgetCards: false });
});

test.each([
  ["token", ""],
  ["", "-100000"],
])("reports settings that are filled in only by half (AC-12)", (token, chatId) => {
  expect(startup(token, chatId, stored)).toMatchObject({ state: "bad_settings", error: expect.any(String) });
});

test("leaves the border on an ordinary restart", () => {
  expect(startup("token", "-100000", stored)).toEqual({
    state: "on",
    error: null,
    moveBorder: false,
    forgetCards: false,
  });
});

describe("moves the border so that missed cards are quiet", () => {
  test.each(["off", "bad_settings"] as const)("after '%s' (AC-07, AC-12, AC-12b)", (state) => {
    expect(startup("token", "-100000", { ...stored, state })).toMatchObject({
      state: "on",
      moveBorder: true,
      forgetCards: false,
    });
  });

  test("when the group is another one, forgetting the old cards (AC-12c)", () => {
    expect(startup("token", "-100999", stored)).toMatchObject({ moveBorder: true, forgetCards: true });
  });
});

test("keeps an unavailable group reported until Telegram accepts it again (AC-11b)", () => {
  expect(startup("token", "-100000", { ...stored, state: "group_unavailable" })).toMatchObject({
    state: "group_unavailable",
    moveBorder: false,
  });
});
