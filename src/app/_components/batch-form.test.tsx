import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BatchForm, type BatchFormProps } from "./batch-form";

const NBSP = "\u00a0";
const base: BatchFormProps = {
  mode: "create",
  components: [{ value: "fan", label: "Кулер" }],
  stores: [{ value: "s1", label: "Prom" }],
  defaults: { componentId: "", quantity: "", unitPrice: "", purchaseDate: "2026-12-24", storeId: "" },
  action: async () => ({}),
};
const html = (props: Partial<BatchFormProps> = {}) => renderToStaticMarkup(<BatchForm {...base} {...props} />).replaceAll(NBSP, " ");

describe("BatchForm", () => {
  it("create: component, quantity, price, date (today by default) and store", () => {
    const out = html();
    for (const label of ["Компонент", "Кількість", "Ціна за шт", "Дата закупівлі", "Магазин"]) expect(out).toContain(label);
    expect(out).toContain('value="2026-12-24"');
    expect(out).toContain('type="date"');
    expect(out).toContain("Зберегти");
    expect(out).not.toContain("Видалити партію");
  });

  it("edit of an unused batch: every field editable and the delete step is offered", () => {
    const out = html({ mode: "edit", batchId: "b1", used: false, defaults: { ...base.defaults, componentId: "fan", quantity: "20", unitPrice: "85,00", storeId: "s1" } });
    expect(out).not.toMatch(/name="unitPrice"[^>]*disabled/);
    expect(out).toContain('href="?confirm=delete"');
    expect(out).toContain("Видалити партію");
  });

  it("AC-58: a used batch shows price and date read-only with the explanation and no delete", () => {
    const out = html({ mode: "edit", batchId: "b1", used: true, defaults: { ...base.defaults, componentId: "fan", quantity: "20", unitPrice: "85,00", storeId: "s1", purchaseDate: "2026-12-01" } });
    expect(out).toContain("Партія вже використана в замовленнях");
    expect(out).toMatch(/<input[^>]*name="unitPrice"[^>]*disabled|<input[^>]*disabled[^>]*name="unitPrice"/);
    expect(out).toMatch(/<input[^>]*name="purchaseDate"[^>]*disabled|<input[^>]*disabled[^>]*name="purchaseDate"/);
    expect(out).not.toContain("Видалити партію");
  });

  it("edit: the component cannot be changed", () => {
    const out = html({ mode: "edit", batchId: "b1", used: false, defaults: { ...base.defaults, componentId: "fan" } });
    expect(out).toMatch(/<select[^>]*name="componentId"[^>]*disabled|<select[^>]*disabled[^>]*name="componentId"/);
  });

  it("no components or stores: tells to add them in the catalogs and does not offer a broken form", () => {
    expect(html({ components: [] })).toContain("Спершу додайте компонент у довідниках");
    expect(html({ stores: [] })).toContain("Спершу додайте магазин у довідниках");
  });
});
