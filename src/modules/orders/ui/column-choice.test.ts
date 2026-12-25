import { expect, test } from "vitest";
import { parseHidden } from "./column-choice";

const known = ["ttn", "cost"];

test("reads the hidden columns", () => {
  expect(parseHidden('["cost"]', known)).toEqual(["cost"]);
});

test.each([null, "", "not json", '{"cost":true}', '"cost"', "[1,2]"])("shows everything for %j", (stored) => {
  expect(parseHidden(stored, known)).toEqual([]);
});

test("drops columns that no longer exist", () => {
  expect(parseHidden('["old","ttn"]', known)).toEqual(["ttn"]);
});
