import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { OrderSummary } from "../../modules/orders/app";
import { OrdersListView } from "./orders-list-view";

const NBSP = "\u00a0";
const order = (over: Partial<OrderSummary>): OrderSummary => ({
  id: "o1",
  orderNumber: 107,
  origin: "system",
  sourceId: "s",
  sourceName: "ОЛХ",
  customerName: "Test User",
  trackingNumber: "2045",
  paymentStatus: "paid",
  deliveryStatus: "shipped",
  cancelled: false,
  saleAmountKop: 170000,
  netProfitKop: 0,
  payoutKop: 0,
  payoutBelowThreshold: false,
  createdAt: "x",
  ...over,
});
const html = (orders: OrderSummary[], query = "") => renderToStaticMarkup(<OrdersListView orders={orders} query={query} />).replaceAll(NBSP, " ");

describe("OrdersListView", () => {
  it("shows number, customer, tracking number, amount and both statuses, linked to the card", () => {
    const out = html([order({})]);
    expect(out).toContain("107");
    expect(out).toContain("Test User");
    expect(out).toContain("2045");
    expect(out).toContain("1 700,00 ₴");
    expect(out).toContain(">оплачено<");
    expect(out).toContain(">відправлено<");
    expect(out).toContain('href="/orders/o1"');
  });

  it("a missing customer or tracking number shows a dash, not a broken row", () => {
    const out = html([order({ customerName: null, trackingNumber: null })]);
    expect(out).toContain("—");
  });

  it("a cancelled order keeps its number and shows the «скасовано» badge instead of the statuses", () => {
    const out = html([order({ cancelled: true, orderNumber: 105 })]);
    expect(out).toContain("105");
    expect(out).toContain(">скасовано<");
    expect(out).not.toContain(">оплачено<");
  });

  it("AC-23: several orders with the same tracking number are all shown", () => {
    const out = html([order({ id: "a", orderNumber: 2, trackingNumber: "T" }), order({ id: "b", orderNumber: 1, trackingNumber: "T" })], "T");
    expect(out).toContain('href="/orders/a"');
    expect(out).toContain('href="/orders/b"');
  });

  it("the search field keeps the query and posts by GET", () => {
    const out = html([order({})], "2045");
    expect(out).toContain('method="get"');
    expect(out).toContain('name="tracking"');
    expect(out).toContain('value="2045"');
  });

  it("empty: no orders yet invites the first one", () => {
    const out = html([]);
    expect(out).toContain("Замовлень ще немає");
    expect(out).toContain('href="/orders/new"');
  });

  it("search-empty: says nothing was found for the tracking number", () => {
    const out = html([], "zzz");
    expect(out).toContain("За ТТН нічого не знайдено");
    expect(out).not.toContain("Замовлень ще немає");
  });

  it("always offers «Нове замовлення»", () => {
    expect(html([order({})])).toContain('href="/orders/new"');
  });
});
