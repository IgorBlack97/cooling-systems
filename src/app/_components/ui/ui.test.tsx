import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Alert } from "./alert";
import { AppShell, NAV_ITEMS } from "./app-shell";
import { Button } from "./button";
import { Checkbox } from "./checkbox";
import { FormField } from "./form-field";
import { MoneyField } from "./money-field";
import { NumberField } from "./number-field";
import { SelectField } from "./select-field";
import { TextField } from "./text-field";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

describe("Button", () => {
  it("renders the label, enabled by default", () => {
    const out = html(<Button>Зберегти</Button>);
    expect(out).toContain("Зберегти");
    expect(out).not.toContain('disabled=""');
  });
  it("pending: disabled with «Зберігаю…» and busy", () => {
    const out = html(<Button pending>Зберегти</Button>);
    expect(out).toContain("Зберігаю…");
    expect(out).not.toContain(">Зберегти<");
    expect(out).toContain('disabled=""');
    expect(out).toContain('aria-busy="true"');
  });
  it("disabled", () => {
    expect(html(<Button disabled>Ok</Button>)).toContain('disabled=""');
  });
});

describe("FormField", () => {
  it("shows label, field and the error text under the field, linked for assistive tech", () => {
    const out = html(
      <FormField name="login" label="Логін" error="Вкажіть логін">
        <input id="field-login" />
      </FormField>,
    );
    expect(out).toContain('for="field-login"');
    expect(out).toContain("Вкажіть логін");
    expect(out).toContain('id="field-login-error"');
    expect(out).toContain('role="alert"');
  });
  it("renders no error element without an error", () => {
    expect(html(<FormField name="x" label="X"><input /></FormField>)).not.toContain("role=\"alert\"");
  });
  it("user text is escaped, never injected as HTML", () => {
    const out = html(<FormField name="x" label="X" error={'<img src=x onerror="alert(1)">'}><input /></FormField>);
    expect(out).not.toContain("<img");
    expect(out).toContain("&lt;img");
  });
});

describe("fields", () => {
  it("TextField: name, value, error and aria-invalid", () => {
    const out = html(<TextField name="login" label="Логін" defaultValue="igor" error="Помилка" />);
    expect(out).toContain('name="login"');
    expect(out).toContain('value="igor"');
    expect(out).toContain('aria-invalid="true"');
    expect(out).toContain('aria-describedby="field-login-error"');
  });
  it("TextField: password type", () => {
    expect(html(<TextField name="p" label="Пароль" type="password" />)).toContain('type="password"');
  });
  it("NumberField: integer keyboard, step for tenths of a gram", () => {
    const out = html(<NumberField name="qty" label="Кількість" />);
    expect(out).toContain('inputMode="numeric"');
    const grams = html(<NumberField name="w" label="Вага" step="0.1" />);
    expect(grams).toContain('step="0.1"');
    expect(grams).toContain('inputMode="decimal"');
  });
  it("MoneyField: hryvnia text input with a decimal keyboard and the ₴ suffix", () => {
    const out = html(<MoneyField name="sale" label="Сума продажу" defaultValue="1700,00" />);
    expect(out).toContain('inputMode="decimal"');
    expect(out).toContain('value="1700,00"');
    expect(out).toContain("₴");
  });
  it("SelectField: options, placeholder and selection", () => {
    const out = html(
      <SelectField name="source" label="Джерело" placeholder="Оберіть" defaultValue="b" options={[{ value: "a", label: "Prom" }, { value: "b", label: "ОЛХ" }]} />,
    );
    expect(out).toContain("Оберіть");
    expect(out).toContain("Prom");
    expect(out).toMatch(/<option value="b" selected="">ОЛХ<\/option>/);
  });
  it("Checkbox: label, name and checked state", () => {
    const out = html(<Checkbox name="taxExempt" label="Без податку" defaultChecked />);
    expect(out).toContain('type="checkbox"');
    expect(out).toContain("Без податку");
    expect(out).toContain('checked=""');
  });
});

describe("Alert", () => {
  it.each(["error", "info", "success", "warning"] as const)("%s variant renders its message", (variant) => {
    const out = html(<Alert variant={variant}>Повідомлення</Alert>);
    expect(out).toContain("Повідомлення");
    expect(out).toContain(`data-variant="${variant}"`);
  });
  it("errors use role=alert, others role=status", () => {
    expect(html(<Alert variant="error">x</Alert>)).toContain('role="alert"');
    expect(html(<Alert variant="info">x</Alert>)).toContain('role="status"');
  });
});

describe("AppShell", () => {
  it("lists six sections and sign out in the side menu, four plus «Ще» in the bottom bar", () => {
    expect(NAV_ITEMS.map((i) => i.label)).toEqual(["Панель", "Склад", "Замовлення", "Виплати", "Довідники", "Налаштування"]);
    const out = html(<AppShell current="/orders" signOut="/logout">Вміст</AppShell>);
    const side = out.slice(out.indexOf('data-nav="side"'), out.indexOf('data-nav="bottom"'));
    for (const item of NAV_ITEMS) expect(side).toContain(item.label);
    expect(side).toContain("Вийти");
    const bottom = out.slice(out.indexOf('data-nav="bottom"'));
    for (const label of ["Панель", "Склад", "Замовлення", "Виплати", "Ще", "Довідники", "Налаштування", "Вийти"]) expect(bottom).toContain(label);
    expect(out).toContain("Вміст");
  });
  it("marks the current section", () => {
    const out = html(<AppShell current="/orders" signOut="/logout">x</AppShell>);
    expect(out).toContain('aria-current="page"');
    expect(out.match(/aria-current="page"/g)?.length).toBe(2); // once per layout
  });
  it("shows the side menu from 1280 px and the bottom bar below it (360 px reference)", () => {
    const out = html(<AppShell current="/" signOut="/logout">x</AppShell>);
    expect(out).toMatch(/data-nav="side"[^>]*class="[^"]*\bhidden\b[^"]*xl:flex/);
    expect(out).toMatch(/data-nav="bottom"[^>]*class="[^"]*xl:hidden/);
  });
});
