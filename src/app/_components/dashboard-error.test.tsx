import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DashboardError } from "./dashboard-error";

describe("DashboardError", () => {
  it("shows the read failure and a retry button", () => {
    const out = renderToStaticMarkup(<DashboardError retry={() => {}} />);
    expect(out).toContain("Не вдалося завантажити дані");
    expect(out).toContain("Спробувати ще");
    expect(out).toContain('role="alert"');
  });
  it("never shows the technical error", () => {
    const out = renderToStaticMarkup(<DashboardError retry={() => {}} />);
    expect(out).not.toMatch(/SQLITE|stack|Error:/i);
  });
});
