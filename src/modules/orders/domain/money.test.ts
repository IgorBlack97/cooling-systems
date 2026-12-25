import { describe, expect, it } from "vitest";
import { computeOrderMoney, computeProfit, printCostKop } from "./money";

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

describe("computeProfit (cost already known)", () => {
  it("recomputes profit and payout from a stored cost: 1 500 UAH at 0,93 with cost 800 → 595 / 495 (AC-57, AC-67)", () => {
    const p = computeProfit({ saleAmountKop: 150000, taxCoeffHundredths: 93, taxExempt: false, costKop: 80000 });
    expect(p).toEqual({ netProfitKop: 59500, payoutKop: 49500, payoutBelowThreshold: false });
  });

  it("uses coefficient 1 when tax-exempt, and the stored coefficient again when the flag is cleared (AC-67)", () => {
    const base = { saleAmountKop: 150000, taxCoeffHundredths: 93, costKop: 80000 };
    expect(computeProfit({ ...base, taxExempt: true }).netProfitKop).toBe(70000);
    expect(computeProfit({ ...base, taxExempt: false }).netProfitKop).toBe(59500);
  });

  it("agrees with computeOrderMoney for the same facts", () => {
    const full = computeOrderMoney({ ...base, saleAmountKop: 123456, allocationsCostKop: 5000, printWeightDg: 1205, pricePerGramKop: 65 });
    const part = computeProfit({ saleAmountKop: 123456, taxCoeffHundredths: 93, taxExempt: false, costKop: full.costKop });
    expect(part.netProfitKop).toBe(full.netProfitKop);
    expect(part.payoutKop).toBe(full.payoutKop);
  });

  it("flags a profit under 100 UAH and pays nothing", () => {
    expect(computeProfit({ saleAmountKop: 1000, taxCoeffHundredths: 93, taxExempt: false, costKop: 5000 })).toEqual({
      netProfitKop: -4070,
      payoutKop: 0,
      payoutBelowThreshold: true,
    });
  });
});

describe("printCostKop (review G12: one rule for create, preview and edit)", () => {
  it("is weight in tenths of a gram × price per gram, a half rounded up", () => {
    expect(printCostKop(1200, 150)).toBe(18000); // 120 g × 1,50 ₴
    expect(printCostKop(5, 1)).toBe(1); // 0,5 g × 0,01 ₴ = 0,5 kop, half up
    expect(printCostKop(4, 1)).toBe(0);
    expect(printCostKop(0, 500)).toBe(0);
  });

  it("agrees with computeOrderMoney", () => {
    expect(computeOrderMoney({ ...base, printWeightDg: 1234, pricePerGramKop: 77 }).printCostKop).toBe(printCostKop(1234, 77));
  });
});
