import { describe, expect, it } from "vitest";
import { balanceOf, classify, pendingKop } from "./balance";

const r = (dueKop: number, givenKop: number, paid = true, cancelled = false, payoutKop = dueKop) => ({
  dueKop,
  givenKop,
  paid,
  cancelled,
  payoutKop,
});

describe("balanceOf", () => {
  it("is Σdue − Σgiven (AC-25)", () => {
    expect(balanceOf([r(68100, 0), r(10000, 10000)])).toEqual({ balanceKop: 68100, owedKop: 68100, debtKop: 0 });
  });

  it("is zero after the only payout is given", () => {
    expect(balanceOf([r(68100, 68100)])).toEqual({ balanceKop: 0, owedKop: 0, debtKop: 0 });
  });

  it("a negative balance is the father's debt, not a reduced balance (AC-32)", () => {
    expect(balanceOf([r(0, 68100, false, true, 68100)])).toEqual({ balanceKop: -68100, owedKop: 0, debtKop: 68100 });
  });

  it("the debt is offset by a new paid payout without any extra action (AC-50)", () => {
    expect(balanceOf([r(0, 68100, false, true, 68100), r(78100, 0)])).toEqual({
      balanceKop: 10000,
      owedKop: 10000,
      debtKop: 0,
    });
  });

  it("is zero for an empty list", () => {
    expect(balanceOf([])).toEqual({ balanceKop: 0, owedKop: 0, debtKop: 0 });
  });

  it("does not count pending payouts of unpaid orders (AC-27)", () => {
    expect(balanceOf([r(0, 0, false, false, 68100), r(5000, 0)]).balanceKop).toBe(5000);
  });

  it("works with imported payouts stored as transferred", () => {
    expect(balanceOf([r(120000, 120000), r(30000, 0)]).balanceKop).toBe(30000);
  });
});

describe("pendingKop (AC-27)", () => {
  it("sums the expected payouts of unpaid, not cancelled orders", () => {
    expect(pendingKop([r(0, 0, false, false, 68100), r(0, 0, false, false, 1000), r(5000, 0), r(0, 0, false, true, 9999)])).toBe(69100);
  });
});

describe("classify", () => {
  it("an unpaid live order is pending, shown apart from what is due (AC-27)", () => {
    expect(classify(r(0, 0, false, false, 68100))).toBe("pending");
  });

  it("a paid order is due, given or not", () => {
    expect(classify(r(68100, 0))).toBe("due");
    expect(classify(r(68100, 68100))).toBe("due");
  });

  it("a row where more was given than is due is a separate adjustment line (AC-54, AC-32)", () => {
    expect(classify(r(0, 68100, false, false, 68100))).toBe("adjustment");
    expect(classify(r(0, 68100, false, true, 68100))).toBe("adjustment");
  });

  it("a payout restored by paying again with the same amount is back to due (AC-71)", () => {
    expect(classify(r(68100, 68100))).toBe("due");
  });
});
