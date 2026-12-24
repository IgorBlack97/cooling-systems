import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Dashboard } from "../../modules/dashboard/app";
import { DashboardView } from "./dashboard-view";

const NBSP = "\u00a0";
const html = (data: Dashboard) => renderToStaticMarkup(<DashboardView data={data} />).replaceAll(NBSP, " ");

const full: Dashboard = {
  stock: [
    { componentId: "fan", name: "Кулер", remaining: 10 },
    { componentId: "ctl", name: "Контролер", remaining: 5 },
    { componentId: "psu", name: "Блок живлення", remaining: 2 },
  ],
  purchasedKop: 281500,
  soldKop: 150000,
  paidKop: 100000,
  kits: [{ presetId: "p1", name: "3 кулери і БЖ", kits: 2, limitingComponent: { componentId: "psu", name: "Блок живлення" } }],
  lowStock: [{ componentId: "psu", name: "Блок живлення", remaining: 2, threshold: 3 }],
};

describe("DashboardView", () => {
  it("AC-34: stock per component, purchased, sold and the separate «з них оплачено» line", () => {
    const out = html(full);
    expect(out).toContain("Закуплено");
    expect(out).toContain("2 815,00 ₴");
    expect(out).toContain("Продано");
    expect(out).toContain("1 500,00 ₴");
    expect(out).toMatch(/з них оплачено[^<]*<[^>]*>[^<]*1 000,00 ₴|з них оплачено[\s\S]{0,200}1 000,00 ₴/);
    for (const c of full.stock) expect(out).toContain(c.name);
  });

  it("AC-35: kits per preset with the limiting component", () => {
    const out = html(full);
    expect(out).toContain("3 кулери і БЖ");
    expect(out).toContain("Блок живлення");
    expect(out).toMatch(/обмежує/i);
  });

  it("AC-36 / AC-66: low stock shows remaining against the threshold and a link to set it", () => {
    const out = html(full);
    expect(out).toContain("Закінчується");
    expect(out).toContain("2 / поріг 3");
    expect(out).toContain('href="/catalogs/components/psu"');
    expect(out).toContain("Задати поріг");
  });

  it("zero kits: shows 0 and still names the limiting component", () => {
    const out = html({ ...full, kits: [{ presetId: "p1", name: "Набір", kits: 0, limitingComponent: { componentId: "ctl", name: "Контролер" } }] });
    expect(out).toMatch(/>0</);
    expect(out).toContain("Контролер");
  });

  it("low-stock-empty: «Нічого не закінчується» when no component reached its threshold", () => {
    expect(html({ ...full, lowStock: [] })).toContain("Нічого не закінчується");
  });

  it("empty: an empty warehouse invites the first component", () => {
    const out = html({ stock: [], purchasedKop: 0, soldKop: 0, paidKop: 0, kits: [], lowStock: [] });
    expect(out).toContain("Склад порожній, додайте перший компонент");
    expect(out).toContain('href="/catalogs"');
  });

  it("no presets: says so instead of an empty table", () => {
    expect(html({ ...full, kits: [] })).toContain("Пресетів ще немає");
  });

  it("AC-37: shows no loss line, only sold and paid", () => {
    const out = html(full);
    expect(out).not.toMatch(/збит/i);
  });

  it("lays out in one column and in two columns from 1280 px", () => {
    const out = html(full);
    expect(out).toContain("xl:grid-cols-2");
  });
});
