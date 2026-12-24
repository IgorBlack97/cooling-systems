import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Card } from "./card";
import { ConfirmPanel } from "./confirm-panel";
import { DataList } from "./data-list";
import { EmptyState } from "./empty-state";
import { Money } from "./money";
import { Skeleton } from "./skeleton";
import { StatCard } from "./stat-card";
import { type BadgeStatus, StatusBadge } from "./status-badge";
import { Tabs } from "./tabs";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const NBSP = "\u00a0";

describe("StatusBadge", () => {
  const cases: [BadgeStatus, string][] = [
    ["unpaid", "не оплачено"],
    ["paid", "оплачено"],
    ["not_shipped", "не відправлено"],
    ["shipped", "відправлено"],
    ["received", "отримано"],
    ["not_given", "не віддано"],
    ["given", "віддано"],
    ["cancelled", "скасовано"],
    ["archived", "архів"],
    ["exhausted", "вичерпана"],
  ];
  it.each(cases)("%s always carries its text, never colour alone", (status, label) => {
    const out = html(<StatusBadge status={status} />);
    expect(out).toContain(`>${label}<`);
    expect(out).toContain(`data-status="${status}"`);
  });
});

describe("Money", () => {
  it("formats kopecks as hryvnias", () => {
    expect(html(<Money kop={123456} />)).toContain(`1${NBSP}234,56${NBSP}₴`);
  });
  it("marks a negative amount and never wraps", () => {
    const out = html(<Money kop={-18600} />);
    expect(out).toContain(`−186,00${NBSP}₴`);
    expect(out).toContain('data-negative="true"');
    expect(out).toContain("whitespace-nowrap");
  });
  it("zero is shown as zero, not as a dash", () => {
    expect(html(<Money kop={0} />)).toContain(`0,00${NBSP}₴`);
  });
});

describe("Card and StatCard", () => {
  it("Card shows an optional title and its content", () => {
    const out = html(<Card title="Баланс">вміст</Card>);
    expect(out).toContain("Баланс");
    expect(out).toContain("вміст");
  });
  it("StatCard shows label, value and hint", () => {
    const out = html(<StatCard label="Закуплено" value={<Money kop={100000} />} hint="з усіх партій" />);
    expect(out).toContain("Закуплено");
    expect(out).toContain(`1${NBSP}000,00${NBSP}₴`);
    expect(out).toContain("з усіх партій");
  });
});

describe("Skeleton and EmptyState", () => {
  it("Skeleton announces loading politely and hides the blocks", () => {
    const out = html(<Skeleton lines={3} />);
    expect(out).toContain('role="status"');
    expect(out).toContain("Завантаження");
    expect(out.match(/animate-pulse/g)?.length).toBe(3);
  });
  it("EmptyState has a title, a hint and the action", () => {
    const out = html(<EmptyState title="Партій ще немає" hint="Додайте першу партію" action={<a href="/stock/new">Додати</a>} />);
    expect(out).toContain("Партій ще немає");
    expect(out).toContain("Додайте першу партію");
    expect(out).toContain('href="/stock/new"');
  });
});

describe("Tabs", () => {
  const items = [
    { key: "components", label: "Компоненти", href: "?tab=components" },
    { key: "stores", label: "Магазини", href: "?tab=stores" },
    { key: "presets", label: "Пресети", href: "?tab=presets" },
  ];
  it("renders every tab as a link and marks the current one", () => {
    const out = html(<Tabs items={items} current="stores" label="Довідники" />);
    for (const i of items) expect(out).toContain(i.label);
    expect(out.match(/aria-current="page"/g)?.length).toBe(1);
    expect(out).toMatch(/aria-current="page"[^>]*>Магазини|href="\?tab=stores"[^>]*aria-current="page"/);
  });
});

describe("ConfirmPanel", () => {
  it("is a step on the screen, not a modal dialog, and offers confirm and cancel", () => {
    const out = html(
      <ConfirmPanel title="Скасувати замовлення №7?" confirmLabel="Скасувати замовлення" action="/orders/7/cancel" cancelHref="/orders/7">
        Компоненти повернуться в ті самі партії.
      </ConfirmPanel>,
    );
    expect(out).toContain("Скасувати замовлення №7?");
    expect(out).toContain("Компоненти повернуться");
    expect(out).toContain('action="/orders/7/cancel"');
    expect(out).toContain('method="post"');
    expect(out).toContain('href="/orders/7"');
    expect(out).toContain("Не скасовувати");
    expect(out).not.toContain("<dialog");
    expect(out).not.toContain('aria-modal');
  });
  it("custom cancel label and a pending confirm button", () => {
    const out = html(
      <ConfirmPanel title="t" confirmLabel="Так" cancelLabel="Ні" action="/x" cancelHref="/y" pending>
        m
      </ConfirmPanel>,
    );
    expect(out).toContain(">Ні<");
    expect(out).toContain("Зберігаю…");
  });
});

describe("DataList", () => {
  type Row = { id: string; name: string; qty: number };
  const rows: Row[] = [
    { id: "a", name: "Кулер ID-Cooling", qty: 4 },
    { id: "b", name: "Блок живлення", qty: 0 },
  ];
  const columns = [
    { key: "name", header: "Назва", primary: true, render: (r: Row) => r.name },
    { key: "qty", header: "Залишок", render: (r: Row) => String(r.qty) },
  ];

  it("renders the same data as a table and as cards", () => {
    const out = html(<DataList rows={rows} rowKey={(r) => r.id} columns={columns} empty={{ title: "Порожньо" }} />);
    expect(out).toContain("<table");
    expect(out).toContain("<th");
    for (const r of rows) expect(out.split(r.name).length - 1).toBe(2); // once in the table, once in a card
    expect(out).toContain("Залишок");
  });

  it("shows the table from 1280 px and cards below it", () => {
    const out = html(<DataList rows={rows} rowKey={(r) => r.id} columns={columns} empty={{ title: "Порожньо" }} />);
    expect(out).toMatch(/data-layout="table"[^>]*class="[^"]*hidden[^"]*xl:block/);
    expect(out).toMatch(/data-layout="cards"[^>]*class="[^"]*xl:hidden/);
  });

  it("empty rows show the EmptyState instead of an empty table", () => {
    const out = html(<DataList rows={[]} rowKey={(r: Row) => r.id} columns={columns} empty={{ title: "Замовлень ще немає", hint: "Створіть перше" }} />);
    expect(out).toContain("Замовлень ще немає");
    expect(out).toContain("Створіть перше");
    expect(out).not.toContain("<table");
  });

  it("links the primary cell when the row has a link", () => {
    const out = html(<DataList rows={rows} rowKey={(r) => r.id} columns={columns} rowHref={(r) => `/stock/${r.id}`} empty={{ title: "x" }} />);
    expect(out).toContain('href="/stock/a"');
  });

  it("long text wraps instead of scrolling the page sideways", () => {
    const out = html(<DataList rows={rows} rowKey={(r) => r.id} columns={columns} empty={{ title: "x" }} />);
    expect(out).toContain("break-words");
    expect(out).toContain("min-w-0");
  });

  it("escapes user text", () => {
    const out = html(<DataList rows={[{ id: "x", name: "<b>x</b>", qty: 1 }]} rowKey={(r) => r.id} columns={columns} empty={{ title: "x" }} />);
    expect(out).not.toContain("<b>x</b>");
    expect(out).toContain("&lt;b&gt;");
  });
});
