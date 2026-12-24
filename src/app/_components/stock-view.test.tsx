import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { StockOverview } from "../../modules/inventory/app";
import { StockView } from "./stock-view";

const NBSP = "\u00a0";
const html = (stock: StockOverview) => renderToStaticMarkup(<StockView stock={stock} storeNames={{ s1: "Prom", s2: "Rozetka" }} />).replaceAll(NBSP, " ");

const batch = (over: Record<string, unknown>) => ({
  id: "b",
  storeId: "s1",
  purchaseDate: "2026-12-01",
  initialQuantity: 10,
  unitPriceKop: 8500,
  remaining: 10,
  writtenOff: 0,
  used: false,
  ...over,
});

const stock: StockOverview = {
  totalPurchasedKop: 170000,
  components: [
    {
      componentId: "fan",
      name: "Кулер",
      lowStockThreshold: null,
      archived: false,
      remaining: 20,
      purchasedKop: 170000,
      batches: [batch({ id: "a", remaining: 0, used: true, writtenOff: 10 }), batch({ id: "b2", purchaseDate: "2026-12-10", initialQuantity: 20, remaining: 20, storeId: "s2" })],
    },
  ],
};

describe("StockView", () => {
  it("AC-05: shows the purchased total, the remainder and the batches with store, date and price", () => {
    const out = html(stock);
    expect(out).toContain("Закуплено");
    expect(out).toContain("1 700,00 ₴");
    expect(out).toContain("Кулер");
    expect(out).toContain("Prom");
    expect(out).toContain("Rozetka");
    expect(out).toContain("01.12.2026");
    expect(out).toContain("85,00 ₴");
  });

  it("AC-60: batches keep the FIFO order they come in (older date first)", () => {
    const out = html(stock);
    expect(out.indexOf("01.12.2026")).toBeLessThan(out.indexOf("10.12.2026"));
  });

  it("an exhausted batch stays in the list with the «вичерпана» badge", () => {
    const out = html(stock);
    expect(out).toContain(">вичерпана<");
    expect(out.match(/data-status="exhausted"/g)?.length).toBe(2); // table and card layouts
  });

  it("links every batch to its form and offers «Додати партію»", () => {
    const out = html(stock);
    expect(out).toContain('href="/stock/batches/a"');
    expect(out).toContain('href="/stock/batches/b2"');
    expect(out).toContain('href="/stock/batches/new"');
    expect(out).toContain("Додати партію");
  });

  it("shows a component without batches with an empty hint", () => {
    const out = html({ totalPurchasedKop: 0, components: [{ ...stock.components[0], remaining: 0, purchasedKop: 0, batches: [] }] });
    expect(out).toContain("Кулер");
    expect(out).toContain("Партій ще немає");
  });

  it("empty: no component at all sends the owner to the catalogs", () => {
    const out = html({ totalPurchasedKop: 0, components: [] });
    expect(out).toContain("Компонентів ще немає");
    expect(out).toContain('href="/catalogs"');
    expect(out).toContain("До довідників");
  });
});
