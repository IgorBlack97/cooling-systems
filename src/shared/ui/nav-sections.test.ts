import { expect, test } from "vitest";
import { activeSection, SECTIONS } from "./nav-sections";

test("lists the sections with orders first", () => {
  expect(SECTIONS.map((section) => section.label)).toEqual(["Замовлення", "Склад", "Статистика", "Налаштування"]);
});

test.each([
  ["/orders", "/orders"],
  ["/orders/new", "/orders"],
  ["/inventory", "/inventory"],
  ["/statistics", "/statistics"],
  ["/settings", "/settings"],
])("marks the section of %s", (pathname, href) => {
  expect(activeSection(pathname)).toBe(href);
});

test("marks nothing outside the sections", () => {
  expect(activeSection("/")).toBeNull();
  expect(activeSection("/ordersx")).toBeNull();
});
