import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SettingsForm, type SettingsFormProps } from "./settings-form";

const props: SettingsFormProps = { defaults: { taxCoeff: "0,93", pricePerGram: "0,60" }, action: async () => ({}) };
const html = (over: Partial<SettingsFormProps> = {}) => renderToStaticMarkup(<SettingsForm {...props} {...over} />);

describe("SettingsForm", () => {
  it("default: the two current values, the hint that they only apply to new orders, and a save button", () => {
    const out = html();
    expect(out).toContain("Коефіцієнт податку");
    expect(out).toContain("Ціна грама друку");
    expect(out).toContain('value="0,93"');
    expect(out).toContain('value="0,60"');
    expect(out).toContain("Діє лише на нові замовлення");
    expect(out).toContain("Зберегти");
  });

  it("both fields are text fields: the domain parses the typed text, the browser never rounds it", () => {
    expect(html()).not.toContain('type="number"');
  });

  it("has no password change: that stays with the command line", () => {
    expect(html().toLowerCase()).not.toContain("пароль");
  });
});
