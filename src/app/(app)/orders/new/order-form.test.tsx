import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../actions", () => ({ previewOrderAction: vi.fn(), previewFieldsAction: vi.fn(), createOrderAction: vi.fn() }));

import type { OrderFormState } from "../../../_lib/order-form";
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

describe("OrderForm editing (SCR-07)", () => {
  const initial: OrderFormState = {
    presetId: "",
    kit: [{ componentId: "fan", quantity: "3", manual: false, picks: {} }],
    printWeight: "120,0",
    saleAmount: "1700,00",
    sourceId: "olx",
    customerName: "Test User",
    trackingNumber: "NP1",
    taxExempt: false,
  };
  const edit = (limited: boolean, over: Partial<NonNullable<OrderFormProps["edit"]>> = {}) => ({
    orderId: "o1",
    initial,
    limited,
    cancelHref: "/orders/o1",
    save: async () => ({}),
    ...over,
  });

  it("AC-21 edit-full: the saved kit, weight and fields are in the form and the quantity can change", () => {
    const out = html({ edit: edit(false) });
    expect(out).toContain('aria-label="Кулер: кількість"');
    expect(out).toContain('value="3"');
    expect(out).toContain('value="120,0"');
    expect(out).toContain('value="1700,00"');
    expect(out).toContain('value="Test User"');
    expect(out).toContain('value="NP1"');
    expect(out).toContain('href="/orders/o1"');
    expect(out).toContain("Не зберігати");
    expect(out).not.toContain("Пресет");
  });

  it("AC-22 edit-limited: the kit and the weight are read-only with the reason, the other fields stay editable", () => {
    const out = html({ edit: edit(true) });
    expect(out).toContain("Кулер × 3");
    expect(out).not.toContain('aria-label="Кулер: кількість"');
    expect(out).not.toContain('name="printWeight"');
    expect(out).toContain("120,0");
    expect(out).toContain("Після відправлення склад і вага друку не змінюються, а лишається скасування замовлення");
    expect(out).toContain('name="saleAmount"');
    expect(out).toContain('name="trackingNumber"');
    expect(out).toContain('name="customerName"');
    expect(out).toContain('name="sourceId"');
    expect(out).toContain('name="taxExempt"');
    expect(out).not.toContain("Видалити зі складу");
    expect(out).not.toContain("Обрати іншу партію");
  });

  it("AC-52 imported (no kit): the fields can be edited and no kit section is shown", () => {
    const out = html({ edit: edit(true, { initial: { ...initial, kit: [], printWeight: "0,0" } }) });
    expect(out).not.toContain("Склад комплекту");
    expect(out).toContain('name="saleAmount"');
  });
  describe("review R2: an imported order's money is locked in its edit form", () => {
    const initial: OrderFormState = {
      presetId: "",
      kit: [],
      printWeight: "0,0",
      saleAmount: "1000,00",
      sourceId: "olx",
      customerName: "",
      trackingNumber: "",
      taxExempt: false,
    };
    const edit = (over: Partial<NonNullable<OrderFormProps["edit"]>> = {}): OrderFormProps["edit"] => ({
      orderId: "o1",
      initial,
      limited: true,
      cancelHref: "/orders/o1",
      save: vi.fn(),
      ...over,
    });

    it("makes the sale amount read-only, disables «Без податку» and explains why", () => {
      const out = html({ edit: edit({ moneyLocked: true }) });
      expect(out).toMatch(/<input[^>]*name="saleAmount"[^>]*readOnly=""|<input[^>]*readOnly=""[^>]*name="saleAmount"/);
      expect(out).toMatch(/<input[^>]*name="taxExempt"[^>]*disabled=""|<input[^>]*disabled=""[^>]*name="taxExempt"/);
      expect(out).toContain("прибуток і виплата збережені як перенесено");
    });

    it("leaves both editable for an ordinary shipped order", () => {
      const out = html({ edit: edit({ moneyLocked: false }) });
      expect(out).not.toContain("readOnly");
      expect(out).not.toContain("прибуток і виплата збережені як перенесено");
    });
  });
});

