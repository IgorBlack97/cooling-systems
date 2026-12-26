import { expect, test } from "vitest";
import type { CardOrder } from "@/modules/orders";
import { cardText } from "./card-text";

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
  expect(cardText(order)).toBe("Замовлення №12\nКомплект: Kit 92\nТТН: TEST-0001\nСтан: Прийняте");
});

test("leaves the kit line out when the order has no kit name", () => {
  expect(cardText({ ...order, kitName: null })).toBe("Замовлення №12\nТТН: TEST-0001\nСтан: Прийняте");
});

test("names the cancelled state", () => {
  expect(cardText({ ...order, status: "cancelled" })).toMatch(/\nСтан: Скасоване$/);
});

test("marks a done order with a check so it is easy to skip", () => {
  expect(cardText({ ...order, status: "done" })).toMatch(/\nСтан: ✅ Виконане$/);
});

test("marks a done and paid order with two checks", () => {
  expect(cardText({ ...order, status: "done", paidAt: new Date() })).toMatch(/\nСтан: ✅ ✅ Виконане й виплачене$/);
});

test("says nothing about a payment before the order is done", () => {
  expect(cardText({ ...order, status: "shipped", paidAt: new Date() })).toMatch(/\nСтан: Відправлене$/);
});

test("names the carrier the tracking number looks like", () => {
  expect(cardText({ ...order, ttn: "20450000000000" })).toMatch(/\nТТН: 20 4500 0000 0000 \(Нова пошта\)\n/);
});

test("says a deleted order is deleted instead of its state (AC-05)", () => {
  const deleted: CardOrder = { ...order, status: "cancelled", deletedAt: new Date() };

  expect(cardText(deleted)).toBe("Замовлення №12\nКомплект: Kit 92\nТТН: TEST-0001\nВидалено");
});
