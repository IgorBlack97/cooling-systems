import { expect, test } from "vitest";
import { activeSection, SECTIONS } from "./nav-sections";

test("lists the three sections with orders first", () => {
  expect(SECTIONS.map((section) => section.label)).toEqual(["Замовлення", "Склад", "Налаштування"]);
});

test.each([
  ["/orders", "/orders"],
  ["/orders/new", "/orders"],
  ["/inventory", "/inventory"],
  ["/settings", "/settings"],
])("marks the section of %s", (pathname, href) => {
  expect(activeSection(pathname)).toBe(href);
});

test("marks nothing outside the sections", () => {
  expect(activeSection("/")).toBeNull();
  expect(activeSection("/ordersx")).toBeNull();
});
