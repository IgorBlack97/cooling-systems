import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RecordForm, type RecordFormProps } from "./record-form";

const props: RecordFormProps = {
  kind: "components",
  mode: "create",
  components: [
    { value: "fan", label: "Кулер" },
    { value: "psu", label: "Блок живлення" },
  ],
  defaults: { name: "", threshold: "", items: [] },
  action: async () => ({}),
};
const html = (over: Partial<RecordFormProps> = {}) => renderToStaticMarkup(<RecordForm {...props} {...over} />);

describe("RecordForm", () => {
  it("component: a name and the threshold, empty meaning no threshold", () => {
    const out = html();
    expect(out).toContain("Назва");
    expect(out).toContain("Поріг «закінчується»");
    expect(out).toContain("порожньо — без порога");
    expect(out).not.toContain("Склад пресета");
    expect(out).toContain("Зберегти");
  });

  it.each(["sources", "stores"] as const)("%s: only a name", (kind) => {
    const out = html({ kind });
    expect(out).toContain("Назва");
    expect(out).not.toContain("Поріг");
    expect(out).not.toContain("Склад пресета");
  });

  it("preset: the kit as rows of component and quantity, with add and remove", () => {
    const out = html({ kind: "presets", defaults: { name: "3 кулери і БЖ", threshold: "", items: [{ componentId: "fan", quantity: "3" }] } });
    expect(out).toContain("Склад пресета");
    expect(out).toContain('value="3 кулери і БЖ"');
    expect(out).toContain('aria-label="Кількість, рядок 1"');
    expect(out).toContain("Додати рядок");
    expect(out).toContain("Прибрати");
    expect(out).not.toContain("Поріг");
  });

  it("edit: the saved name and threshold are in the fields", () => {
    const out = html({ mode: "edit", recordId: "c1", defaults: { name: "Блок живлення", threshold: "3", items: [] } });
    expect(out).toContain('value="Блок живлення"');
    expect(out).toContain('value="3"');
  });
});
