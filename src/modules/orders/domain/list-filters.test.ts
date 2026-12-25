import { expect, test } from "vitest";
import { isFiltered, parseListFilters } from "./list-filters";

test("reads the filters from the address", () => {
  expect(parseListFilters({ q: " TEST ", status: "done", paid: "unpaid", deleted: "1" })).toEqual({
    search: "TEST",
    status: "done",
    paid: "unpaid",
    deleted: true,
  });
});

test("ignores empty, repeated and unknown values", () => {
  const filters = parseListFilters({ q: ["a", "b"], status: "lost", paid: "", deleted: "yes" });

  expect(filters).toEqual({ search: undefined, status: undefined, paid: undefined, deleted: false });
  expect(isFiltered(filters)).toBe(false);
});

test("knows when something is narrowed", () => {
  expect(isFiltered({ search: "a" })).toBe(true);
  expect(isFiltered({ deleted: true })).toBe(true);
});
