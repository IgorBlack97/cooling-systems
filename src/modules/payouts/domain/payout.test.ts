import { describe, expect, it } from "vitest";
import { AppError } from "../../../shared/errors";
import { dueFor, markGiven, onPaid, onUnpaid, type PayoutRow, restToGiveKop, unmarkGiven } from "./payout";

const row = (over: Partial<PayoutRow> = {}): PayoutRow => ({
  dueKop: 68100,
  givenKop: 0,
  lastGivenKop: 0,
  isGiven: false,
  paid: true,
  cancelled: false,
  ...over,
});

const codeOf = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    return (e as AppError).code;
  }
  throw new Error("expected an AppError");
};

describe("dueFor", () => {
  it("is the payout when the order is paid and not cancelled", () => {
    expect(dueFor({ payoutKop: 68100, paid: true, cancelled: false })).toBe(68100);
  });
  it("is zero for an unpaid order", () => {
    expect(dueFor({ payoutKop: 68100, paid: false, cancelled: false })).toBe(0);
  });
  it("is zero for a cancelled order", () => {
    expect(dueFor({ payoutKop: 68100, paid: true, cancelled: true })).toBe(0);
  });
  it.each([-1, 1.5])("rejects an invalid payout %s", (payoutKop) => {
    expect(codeOf(() => dueFor({ payoutKop, paid: true, cancelled: false }))).toBe("payout.invalid_amount");
  });
});

describe("markGiven", () => {
  it("records the whole payout as given when the father owes nothing (AC-25)", () => {
    expect(markGiven(row(), 0)).toMatchObject({ givenKop: 68100, isGiven: true });
  });

  it("still gives the full amount when the rest of the balance is positive", () => {
    expect(markGiven(row(), 250000)).toMatchObject({ givenKop: 68100, isGiven: true });
  });

  it("keeps only the real cash when a debt is offset: debt 681, payout 781 → given 100 (AC-50)", () => {
    const next = markGiven(row({ dueKop: 78100 }), -68100);
    expect(next.givenKop).toBe(10000);
    expect(next.isGiven).toBe(true);
  });

  it("a debt larger than the payout leaves nothing to hand over", () => {
    expect(markGiven(row({ dueKop: 78100 }), -200000).givenKop).toBe(0);
  });

  it("allows marking a zero payout as given", () => {
    expect(markGiven(row({ dueKop: 0 }), 0)).toMatchObject({ givenKop: 0, isGiven: true });
  });

  it("refuses an unpaid order and says the payout is due only when paid (AC-69)", () => {
    expect(codeOf(() => markGiven(row({ paid: false, dueKop: 0 }), 0))).toBe("payout.not_payable");
    try {
      markGiven(row({ paid: false, dueKop: 0 }), 0);
    } catch (e) {
      expect((e as AppError).message).toContain("оплачен");
    }
  });

  it("refuses a cancelled order", () => {
    expect(codeOf(() => markGiven(row({ cancelled: true, dueKop: 0 }), 0))).toBe("payout.not_payable");
  });

  it("marking an already given payout changes nothing", () => {
    const given = row({ givenKop: 68100, isGiven: true });
    expect(markGiven(given, 0)).toEqual(given);
  });

  it("does not mutate the row", () => {
    const input = row();
    markGiven(input, 0);
    expect(input.isGiven).toBe(false);
  });
});

describe("markGiven never lowers what was already given (AC-71, AC-32, AC-50)", () => {
  it("keeps cash that was given before when the order is paid again and nothing is outstanding", () => {
    const next = markGiven(row({ dueKop: 68100, givenKop: 68100 }), -50000);
    expect(next).toMatchObject({ givenKop: 68100, isGiven: true });
  });

  it("keeps a given amount above due", () => {
    expect(markGiven(row({ dueKop: 49500, givenKop: 68100, isGiven: true }), 0).givenKop).toBe(68100);
  });

  it("adds only the missing cash when due grew after the payout was given", () => {
    expect(markGiven(row({ dueKop: 86700, givenKop: 68100, isGiven: true }), 0)).toMatchObject({ givenKop: 86700, isGiven: true });
  });

  it("offsets debt against the missing part only", () => {
    expect(markGiven(row({ dueKop: 86700, givenKop: 68100, isGiven: true }), -10000).givenKop).toBe(76700);
  });
});

describe("unmarkGiven state check", () => {
  it("refuses a row that is not marked as given", () => {
    expect(codeOf(() => unmarkGiven(row({ isGiven: false })))).toBe("payout.not_given");
  });

  it.each([{ paid: false }, { cancelled: true }])("refuses when the order is no longer payable %j", (over) => {
    expect(codeOf(() => unmarkGiven(row({ isGiven: true, givenKop: 68100, lastGivenKop: 68100, ...over })))).toBe("payout.not_payable");
  });
});

describe("markGiven remembers what the last mark added (review R3)", () => {
  it("is the cash added by this mark", () => {
    expect(markGiven(row({ dueKop: 78100 }), -68100)).toMatchObject({ givenKop: 10000, lastGivenKop: 10000 });
  });
  it("is zero when everything was already given before (paid again after an unpay)", () => {
    expect(markGiven(row({ dueKop: 68100, givenKop: 68100 }), 0)).toMatchObject({ givenKop: 68100, lastGivenKop: 0 });
  });
  it("is only the missing part when the due grew after the first mark", () => {
    expect(markGiven(row({ dueKop: 86700, givenKop: 68100, isGiven: true, lastGivenKop: 68100 }), 0)).toMatchObject({
      givenKop: 86700,
      lastGivenKop: 18600,
    });
  });
});

describe("unmarkGiven (AC-70, review R3)", () => {
  it("takes back what the last mark added and returns the payout to 'not given'", () => {
    const next = unmarkGiven(row({ givenKop: 68100, lastGivenKop: 68100, isGiven: true }));
    expect(next).toMatchObject({ givenKop: 0, lastGivenKop: 0, isGiven: false, dueKop: 68100 });
  });

  it("keeps cash that was handed over before the last mark (TBD-5 closed: only the last mark is rolled back)", () => {
    const next = unmarkGiven(row({ dueKop: 68100, givenKop: 68100, lastGivenKop: 0, isGiven: true }));
    expect(next).toMatchObject({ givenKop: 68100, lastGivenKop: 0, isGiven: false });
  });

  it("rolls back only the rest that was given last", () => {
    const next = unmarkGiven(row({ dueKop: 86700, givenKop: 86700, lastGivenKop: 18600, isGiven: true }));
    expect(next.givenKop).toBe(68100);
  });

  it("never takes back more than was given", () => {
    expect(unmarkGiven(row({ givenKop: 1000, lastGivenKop: 5000, isGiven: true })).givenKop).toBe(0);
  });
});

describe("onUnpaid / onPaid", () => {
  it("unpaying zeroes due, resets the status and keeps the given amount (AC-54, AC-32)", () => {
    const next = onUnpaid(row({ givenKop: 68100, isGiven: true }));
    expect(next).toMatchObject({ dueKop: 0, givenKop: 68100, isGiven: false });
  });

  it("paying again restores due and leaves given, so nothing more is owed for it (AC-71)", () => {
    const unpaid = onUnpaid(row({ givenKop: 68100, isGiven: true }));
    const again = onPaid(unpaid, 68100);
    expect(again).toMatchObject({ dueKop: 68100, givenKop: 68100, isGiven: false });
    expect(again.dueKop - again.givenKop).toBe(0);
  });

  it("paying a fresh order sets due to the payout", () => {
    expect(onPaid(row({ dueKop: 0 }), 78100).dueKop).toBe(78100);
  });
});

describe("restToGiveKop (review R1)", () => {
  it("is the missing part of the payout when the father owes nothing", () => {
    expect(restToGiveKop(row({ dueKop: 86700, givenKop: 68100, isGiven: true }), 0)).toBe(18600);
  });
  it("is zero when the father's debt covers everything still outstanding (ADR-0006)", () => {
    expect(restToGiveKop(row({ dueKop: 78100, givenKop: 10000, isGiven: true }), -68100)).toBe(0);
  });
  it("is only what the debt leaves uncovered", () => {
    expect(restToGiveKop(row({ dueKop: 78100, givenKop: 0 }), -50000)).toBe(28100);
  });
  it("is zero for a row that is not payable or fully given", () => {
    expect(restToGiveKop(row({ paid: false }), 0)).toBe(0);
    expect(restToGiveKop(row({ cancelled: true }), 0)).toBe(0);
    expect(restToGiveKop(row({ dueKop: 68100, givenKop: 68100, isGiven: true }), 0)).toBe(0);
  });
  it("is the same amount markGiven adds to what was given", () => {
    const r = row({ dueKop: 78100, givenKop: 0 });
    expect(markGiven(r, -50000).givenKop - r.givenKop).toBe(restToGiveKop(r, -50000));
  });
});
