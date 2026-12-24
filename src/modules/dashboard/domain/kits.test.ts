import { describe, expect, it } from "vitest";
import { computeKits } from "./kits";

const names = { fan: "Кулер", ctl: "Контролер", psu: "Блок живлення" };
const need = [
  { componentId: "fan", quantity: 3 },
  { componentId: "ctl", quantity: 1 },
  { componentId: "psu", quantity: 1 },
];

describe("computeKits", () => {
  it("AC-35: 10 fans, 5 controllers, 2 PSUs for 3+1+1 → 2 kits, the PSU limits", () => {
    const stock = new Map([["fan", 10], ["ctl", 5], ["psu", 2]]);
    expect(computeKits(need, stock, names)).toEqual({ kits: 2, limitingComponent: { componentId: "psu", name: "Блок живлення" } });
  });

  it("takes the floor per component: 10 fans / 3 = 3", () => {
    const stock = new Map([["fan", 10], ["ctl", 50], ["psu", 50]]);
    expect(computeKits(need, stock, names)).toMatchObject({ kits: 3, limitingComponent: { componentId: "fan" } });
  });

  it("zero kits still names the component that is missing", () => {
    const stock = new Map([["fan", 10], ["ctl", 0], ["psu", 4]]);
    expect(computeKits(need, stock, names)).toMatchObject({ kits: 0, limitingComponent: { componentId: "ctl" } });
  });

  it("treats a component absent from the stock as zero", () => {
    expect(computeKits(need, new Map([["fan", 9]]), names).kits).toBe(0);
  });

  it("on a tie the first component of the preset is named", () => {
    const stock = new Map([["fan", 3], ["ctl", 1], ["psu", 1]]);
    expect(computeKits(need, stock, names)).toMatchObject({ kits: 1, limitingComponent: { componentId: "fan" } });
  });

  it("an empty preset gives no kits and no limiting component", () => {
    expect(computeKits([], new Map(), names)).toEqual({ kits: 0, limitingComponent: null });
  });
});
