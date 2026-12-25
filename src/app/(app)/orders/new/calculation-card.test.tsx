import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CalculationCard } from "./calculation-card";

const NBSP = "\u00a0";
const calc = { printCostKop: 1500, costKop: 8500, netProfitKop: 75000, payoutKop: 65000, payoutBelowThreshold: false };
const html = (props: Parameters<typeof CalculationCard>[0]) => renderToStaticMarkup(<CalculationCard {...props} />).replaceAll(NBSP, " ");

describe("CalculationCard", () => {
  it("default: cost, profit and payout of the calculation", () => {
    const out = html({ calc, failure: null, incomplete: false });
    expect(out).toContain("Розрахунок");
    expect(out).toContain("750,00 ₴");
    expect(out).toContain("650,00 ₴");
  });

  it("review R5 (AC-75): an error of the preview shows dashes and its message instead of 0,00 ₴", () => {
    const out = html({ calc: null, failure: "Сума продажу має мати не більше двох знаків після коми", incomplete: false });
    expect(out).not.toContain("0,00 ₴");
    expect(out).toContain("Сума продажу має мати не більше двох знаків після коми");
    expect(out.match(/<dd>—<\/dd>/g)).toHaveLength(4);
  });

  it("AC-10: a shortage hides the figures and says what to do", () => {
    const out = html({ calc: { ...calc, costKop: 0 }, failure: null, incomplete: true });
    expect(out).toContain("Розрахунок буде, коли склад покриє кількість");
    expect(out).not.toContain("750,00 ₴");
  });

  it("AC-26: a profit under 100 UAH warns that the payout is 0", () => {
    const out = html({ calc: { ...calc, netProfitKop: 5000, payoutKop: 0, payoutBelowThreshold: true }, failure: null, incomplete: false });
    expect(out).toContain("менший за 100 грн");
  });
});
