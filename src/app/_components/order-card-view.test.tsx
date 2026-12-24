import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OrderCardView, type OrderCardData } from "./order-card-view";

const NBSP = "\u00a0";
const base: OrderCardData = {
  orderNumber: 107,
  origin: "system",
  cancelled: false,
  customerName: "Test User",
  trackingNumber: "2045",
  sourceName: "ОЛХ",
  paymentStatus: "unpaid",
  deliveryStatus: "not_shipped",
  saleAmountKop: 170000,
  printWeightDg: 1200,
  printCostKop: 7200,
  costKop: 33700,
  netProfitKop: 124300,
  payoutKop: 114300,
  lossKop: null,
  items: [
    { name: "Кулер", quantity: 3 },
    { name: "Блок живлення", quantity: 1 },
  ],
  batches: [{ componentName: "Кулер", purchaseDate: "2026-12-01", quantity: 2, unitPriceKop: 8500 }],
};
const html = (data: Partial<OrderCardData> = {}) => renderToStaticMarkup(<OrderCardView order={{ ...base, ...data }} controls={<p>CONTROLS</p>} />).replaceAll(NBSP, " ");

describe("OrderCardView", () => {
  it("default: number, kit with batches, print, sale, cost, profit, payout, customer and tracking number", () => {
    const out = html();
    expect(out).toContain("#107");
    expect(out).toContain("Кулер");
    expect(out).toContain("3");
    expect(out).toContain("01.12.2026");
    expect(out).toContain("120,0 г");
    expect(out).toContain("72,00 ₴");
    expect(out).toContain("1 700,00 ₴");
    expect(out).toContain("337,00 ₴");
    expect(out).toContain("1 243,00 ₴");
    expect(out).toContain("1 143,00 ₴");
    expect(out).toContain("Test User");
    expect(out).toContain("2045");
    expect(out).toContain("CONTROLS");
    expect(out).not.toContain("Збиток");
  });

  it("shows the two statuses as badges", () => {
    const out = html({ paymentStatus: "paid", deliveryStatus: "received" });
    expect(out).toContain(">оплачено<");
    expect(out).toContain(">отримано<");
  });

  it("a missing customer or tracking number shows a dash", () => {
    expect(html({ customerName: null, trackingNumber: null })).toContain("—");
  });

  it("AC-52 imported: amounts as transferred, no kit and no batches, and an explanation", () => {
    const out = html({ origin: "imported", items: [], batches: [], printWeightDg: 0 });
    expect(out).toContain("Перенесене замовлення");
    expect(out).not.toContain("Склад комплекту");
    expect(out).not.toContain("Вага друку");
    expect(out).toContain("1 700,00 ₴");
  });

  it("AC-33 cancelled: badge, zero profit and payout, components returned, and no editing hint", () => {
    const out = html({ cancelled: true, netProfitKop: 0, payoutKop: 0, batches: [] });
    expect(out).toContain(">скасовано<");
    expect(out).toContain("Компоненти повернено на склад");
    expect(out).toContain("0,00 ₴");
  });

  it("AC-33: the loss of a cancelled order is shown, and only for a cancelled one", () => {
    expect(html({ cancelled: true, lossKop: 15000 })).toContain("Збиток");
    expect(html({ cancelled: true, lossKop: 15000 })).toContain("150,00 ₴");
    expect(html({ lossKop: 15000 })).not.toContain("Збиток");
  });
});
