import { describe, expect, it } from "vitest";
import { computeOrderMoney } from "./money";

const base = {
  saleAmountKop: 0,
  taxCoeffHundredths: 93,
  taxExempt: false,
  allocationsCostKop: 0,
  printWeightDg: 0,
  pricePerGramKop: 0,
};

describe("computeOrderMoney", () => {
  it("net profit = sale × 0.93 − cost: 1 700 − 800 gives 781 UAH (AC-17)", () => {
    const m = computeOrderMoney({ ...base, saleAmountKop: 170000, allocationsCostKop: 80000 });
    expect(m.costKop).toBe(80000);
    expect(m.netProfitKop).toBe(78100);
  });

  it("rounds the taxed amount to the nearest kopeck: 1 234,56 × 0.93 = 1 148,14 (AC-18)", () => {
    const m = computeOrderMoney({ ...base, saleAmountKop: 123456 });
    expect(m.netProfitKop).toBe(114814); // 114814.08
  });

  it("rounds an exact half kopeck up", () => {
    // 50 kop × 93 / 100 = 46.5 → 47
    expect(computeOrderMoney({ ...base, saleAmountKop: 50 }).netProfitKop).toBe(47);
  });

  it("tax-exempt orders use coefficient 1: 1 700 − 800 = 900 UAH (AC-19)", () => {
    const m = computeOrderMoney({ ...base, saleAmountKop: 170000, allocationsCostKop: 80000, taxExempt: true });
    expect(m.netProfitKop).toBe(90000);
  });

  it("print cost: 120,5 g × 0,65 UAH = 7 833 kop, half rounded up (AC-61)", () => {
    const m = computeOrderMoney({ ...base, printWeightDg: 1205, pricePerGramKop: 65 });
    expect(m.printCostKop).toBe(7833);
  });

  it("adds the print cost to the cost of the order", () => {
    const m = computeOrderMoney({
      ...base,
      saleAmountKop: 170000,
      allocationsCostKop: 80000,
      printWeightDg: 1205,
      pricePerGramKop: 65,
    });
    expect(m.costKop).toBe(80000 + 7833);
    expect(m.netProfitKop).toBe(158100 - 87833);
  });

  it("payout = net profit − 100 UAH (AC-26 boundary: above)", () => {
    const m = computeOrderMoney({ ...base, saleAmountKop: 170000, allocationsCostKop: 80000 });
    expect(m.payoutKop).toBe(78100 - 10000);
    expect(m.payoutBelowThreshold).toBe(false);
  });

  it("payout is 0 and the warning is on when net profit is 60 UAH (AC-26)", () => {
    const m = computeOrderMoney({ ...base, saleAmountKop: 6000, taxExempt: true });
    expect(m.netProfitKop).toBe(6000);
    expect(m.payoutKop).toBe(0);
    expect(m.payoutBelowThreshold).toBe(true);
  });

  it("net profit of exactly 100 UAH: payout 0, no warning", () => {
    const m = computeOrderMoney({ ...base, saleAmountKop: 10000, taxExempt: true });
    expect(m.payoutKop).toBe(0);
    expect(m.payoutBelowThreshold).toBe(false);
  });

  it("keeps a negative net profit negative, with payout 0 and the warning", () => {
    const m = computeOrderMoney({ ...base, saleAmountKop: 1000, allocationsCostKop: 5000, taxExempt: true });
    expect(m.netProfitKop).toBe(-4000);
    expect(m.payoutKop).toBe(0);
    expect(m.payoutBelowThreshold).toBe(true);
  });

  it("a zero sale amount is allowed", () => {
    const m = computeOrderMoney({ ...base, allocationsCostKop: 3000 });
    expect(m.netProfitKop).toBe(-3000);
  });

  it("returns integers only", () => {
    const m = computeOrderMoney({ ...base, saleAmountKop: 99999, printWeightDg: 777, pricePerGramKop: 33, allocationsCostKop: 1234 });
    for (const v of [m.printCostKop, m.costKop, m.netProfitKop, m.payoutKop]) expect(Number.isInteger(v)).toBe(true);
  });
});
