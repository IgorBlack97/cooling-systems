import { expect, test } from "vitest";
import type { CardOrder } from "@/modules/orders";
import { cardLinks, cardText } from "./card-text";

const order: CardOrder = {
  id: 12,
  status: "accepted",
  ttn: "TEST-0001",
  kitName: "Kit 92",
  paidAt: null,
  deletedAt: null,
  updatedAt: new Date("2026-12-01T10:00:00Z"),
};

test("shows the number, the kit name, the tracking number and the state (AC-02)", () => {
  expect(cardText(order)).toBe("Замовлення №12\nКомплект: Kit 92\nТТН: TEST-0001\n\nСтан: 📥 Прийняте");
});

test("leaves the kit line out when the order has no kit name", () => {
  expect(cardText({ ...order, kitName: null })).toBe("Замовлення №12\nТТН: TEST-0001\n\nСтан: 📥 Прийняте");
});

test("names the cancelled state", () => {
  expect(cardText({ ...order, status: "cancelled" })).toMatch(/\nСтан: ❌ Скасоване$/);
});

test("marks a done order with a check so it is easy to skip", () => {
  expect(cardText({ ...order, status: "done" })).toMatch(/\nСтан: ✅ Виконане$/);
});

test("marks a done and paid order with two checks", () => {
  expect(cardText({ ...order, status: "done", paidAt: new Date() })).toMatch(/\nСтан: ✅ ✅ Виконане й виплачене$/);
});

test("says nothing about a payment before the order is done", () => {
  expect(cardText({ ...order, status: "shipped", paidAt: new Date() })).toMatch(/\nСтан: 🚚 Відправлене$/);
});

test("names the carrier the tracking number looks like", () => {
  expect(cardText({ ...order, ttn: "20450000000000" })).toMatch(/\nТТН: 20 4500 0000 0000 \(Нова пошта\)\n/);
});

test("says a deleted order is deleted instead of its state (AC-05)", () => {
  const deleted: CardOrder = { ...order, status: "cancelled", deletedAt: new Date() };

  expect(cardText(deleted)).toBe("Замовлення №12\nКомплект: Kit 92\nТТН: TEST-0001\n\n🗑  Видалено");
});

// Every carrier is here: the link is found by the name in the text, so a renamed one would lose it.
test.each([
  ["20450000000000", "20 4500 0000 0000", "https://novaposhta.ua/tracking/20450000000000"],
  ["RA123456789UA", "RA123456789UA", "https://track.ukrposhta.ua/tracking_UA.html?barcode=RA123456789UA"],
  ["200000000000", "2000 0000 0000", "https://meestposhta.com.ua/parcel-track?parcel_number=200000000000"],
])("links %s to the page of its carrier", (ttn, shown, url) => {
  const text = cardText({ ...order, ttn });
  const [link] = cardLinks(text);

  expect(text.slice(link.offset, link.offset + link.length)).toBe(shown);
  expect(link.url).toBe(url);
});

test("links nothing when the carrier is unknown", () => {
  expect(cardLinks(cardText(order))).toEqual([]);
});
