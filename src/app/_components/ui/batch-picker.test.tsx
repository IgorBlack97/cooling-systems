import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BatchPicker, type BatchPickerProps } from "./batch-picker";

const NBSP = "\u00a0";
const noop = () => {};
const batches = [
  { id: "old", purchaseDate: "2026-12-01", storeName: "Prom", remaining: 2, unitPriceKop: 8500 },
  { id: "new", purchaseDate: "2026-12-10", storeName: "Rozetka", remaining: 5, unitPriceKop: 9500 },
  { id: "gone", purchaseDate: "2026-11-01", storeName: "Prom", remaining: 0, unitPriceKop: 7000 },
];
const base: BatchPickerProps = {
  componentName: "Кулер",
  quantity: 3,
  batches,
  lines: [
    { batchId: "old", quantity: 2, unitPriceKop: 8500 },
    { batchId: "new", quantity: 1, unitPriceKop: 9500 },
  ],
  manual: false,
  picks: {},
  missing: 0,
  topUp: [],
  onManual: noop,
  onAuto: noop,
  onPick: noop,
};
const html = (over: Partial<BatchPickerProps> = {}) => renderToStaticMarkup(<BatchPicker {...base} {...over} />).replaceAll(NBSP, " ");

describe("BatchPicker", () => {
  it("fifo-suggestion: lists the proposed split between batches with date, store, quantity and price", () => {
    const out = html();
    expect(out).toContain("01.12.2026");
    expect(out).toContain("× 2");
    expect(out).toContain("85,00 ₴");
    expect(out).toContain("10.12.2026");
    expect(out).toContain("× 1");
    expect(out).toContain("Обрати іншу партію");
  });

  it("AC-12: an exhausted batch is never offered", () => {
    const out = html({ manual: true, picks: { old: 2, new: 1 } });
    expect(out).not.toContain("01.11.2026");
    expect(out).toContain("01.12.2026");
  });

  it("AC-11: manual mode gives a quantity field per batch with what is left, and a way back to FIFO", () => {
    const out = html({ manual: true, picks: { new: 3 } });
    expect(out).toContain('aria-label="Кулер: партія 01.12.2026, взяти"');
    expect(out).toContain('aria-label="Кулер: партія 10.12.2026, взяти"');
    expect(out).toContain('value="3"');
    expect(out).toContain("залишок 5");
    expect(out).toContain("Повернути пропозицію FIFO");
    expect(out).not.toContain("Обрати іншу партію");
  });

  it("AC-12: a chosen batch that is too small says how many to add and from where", () => {
    const out = html({
      manual: true,
      quantity: 3,
      picks: { old: 1 },
      lines: [{ batchId: "old", quantity: 1, unitPriceKop: 8500 }],
      missing: 2,
      topUp: [{ batchId: "new", quantity: 2, unitPriceKop: 9500 }],
    });
    expect(out).toContain('role="status"');
    expect(out).toContain("Бракує 2 шт.");
    expect(out).toContain("добрати 2 з партії 10.12.2026");
  });

  it("no-stock: says so and offers no choice", () => {
    const out = html({ batches: [], lines: [] });
    expect(out).toContain("Немає на складі");
    expect(out).not.toContain("Обрати іншу партію");
    expect(out).not.toContain("<input");
  });

  it("AC-10: a shortage reported for the component is shown as an error", () => {
    const out = html({ lines: [], error: "Залишок не може бути від'ємним: на складі бракує 1 шт." });
    expect(out).toContain('role="alert"');
    expect(out).toContain("бракує 1 шт.");
  });
});
