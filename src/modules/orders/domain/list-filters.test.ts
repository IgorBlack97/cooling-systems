import { expect, test } from "vitest";
import { isFiltered, listAddress, parseListFilters } from "./list-filters";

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

test("the address keeps every filter", () => {
  const filters = { search: "a & b", status: "done", paid: "unpaid", deleted: true } as const;
  const { searchParams } = new URL(listAddress(filters), "http://localhost");

  expect(parseListFilters(Object.fromEntries(searchParams))).toEqual(filters);
  expect(listAddress({})).toBe("/orders");
});
