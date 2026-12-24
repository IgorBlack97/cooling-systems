import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type CatalogRow, CatalogList } from "./catalog-list";

const NBSP = "\u00a0";
const row = (over: Partial<CatalogRow>): CatalogRow => ({ id: "c1", name: "Кулер", archived: false, detail: "поріг 3", ...over });
const html = (props: Partial<Parameters<typeof CatalogList>[0]> = {}) =>
  renderToStaticMarkup(<CatalogList kind="components" rows={[row({})]} showArchived={false} {...props} />).replaceAll(NBSP, " ");

describe("CatalogList", () => {
  it("default: four tabs, the current one marked, a row per record linking to its screen and the add button", () => {
    const out = html();
    for (const label of ["Компоненти", "Пресети", "Джерела замовлень", "Магазини"]) expect(out).toContain(label);
    expect(out).toContain('aria-current="page"');
    expect(out).toContain("Кулер");
    expect(out).toContain("поріг 3");
    expect(out).toContain('href="/catalogs/components/c1"');
    expect(out).toContain('href="/catalogs/components/new"');
    expect(out).toContain("Додати");
  });

  it("tabs keep the archive switch, and the switch itself leads to the other state", () => {
    const off = html({ kind: "stores", rows: [row({ detail: "" })], showArchived: false });
    expect(off).toContain('href="/catalogs?tab=sources"');
    expect(off).toContain('href="/catalogs?tab=stores&amp;archived=1"');
    expect(off).toContain("Показати архівні");
    const on = html({ kind: "stores", rows: [row({ detail: "" })], showArchived: true });
    expect(on).toContain('href="/catalogs?tab=sources&amp;archived=1"');
    expect(on).toContain('href="/catalogs?tab=stores"');
    expect(on).toContain("Сховати архівні");
  });

  it("AC-64 archived: the record stays in the list with the «архів» badge", () => {
    expect(html({ rows: [row({ archived: true })], showArchived: true })).toContain(">архів<");
  });

  it("empty: invites the first record", () => {
    const out = html({ rows: [] });
    expect(out).toContain("Додайте перший запис");
    expect(out).toContain('href="/catalogs/components/new"');
  });

  it("a refusal that came back from an action is shown above the list", () => {
    const out = html({ error: "Запис уже використаний: його можна лише архівувати, а не видалити" });
    expect(out).toContain('role="alert"');
    expect(out).toContain("його можна лише архівувати");
  });
});
