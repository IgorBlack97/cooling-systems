import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../actions", () => ({ previewOrderAction: vi.fn(), createOrderAction: vi.fn() }));

import { OrderForm, type OrderFormProps } from "./order-form";

const NBSP = "\u00a0";
const props: OrderFormProps = {
  components: [
    { id: "fan", name: "Кулер" },
    { id: "psu", name: "Блок живлення" },
  ],
  presets: [{ id: "p1", name: "3 кулери і БЖ", items: [{ componentId: "fan", quantity: 3 }, { componentId: "psu", quantity: 1 }] }],
  sources: [{ id: "olx", name: "OLX" }],
  batches: {
    fan: [
      { id: "f1", purchaseDate: "2026-12-01", storeName: "Prom", remaining: 2, unitPriceKop: 8500 },
      { id: "f2", purchaseDate: "2026-12-10", storeName: "Rozetka", remaining: 5, unitPriceKop: 9500 },
    ],
    psu: [],
  },
  initialPresetId: "",
};
const html = (over: Partial<OrderFormProps> = {}) => renderToStaticMarkup(<OrderForm {...props} {...over} />).replaceAll(NBSP, " ");

describe("OrderForm", () => {
  it("default (new): an empty kit, the money fields and the source choice", () => {
    const out = html();
    for (const label of ["Пресет", "Вага друку", "Сума продажу", "Джерело", "Клієнт", "Без податку", "Зберегти"]) expect(out).toContain(label);
    expect(out).toContain("Розрахунок");
    expect(out).toContain("Додайте до замовлення склад комплекту");
  });

  it("AC-14 from-preset: the kit lines are filled and their quantities stay editable", () => {
    const out = html({ initialPresetId: "p1" });
    expect(out).toContain("Кулер");
    expect(out).toContain("Блок живлення");
    expect(out).toContain('value="3"');
    expect(out).toContain('aria-label="Кулер: кількість"');
    expect(out).toContain("Видалити зі складу");
  });

  it("a component with no batches left shows «Немає на складі» and the others keep their proposal area", () => {
    const out = html({ initialPresetId: "p1" });
    expect(out).toContain("Немає на складі");
  });

  it("every money field is a text field, not a browser number input", () => {
    const out = html();
    expect(out).not.toContain('type="number"');
  });

  it("the calculation card shows kopeck-exact placeholders before the first answer", () => {
    expect(html()).toContain("0,00 ₴");
  });

  it("an unknown preset in the address is ignored instead of breaking the form", () => {
    expect(html({ initialPresetId: "nope" })).toContain("Додайте до замовлення склад комплекту");
  });
});
