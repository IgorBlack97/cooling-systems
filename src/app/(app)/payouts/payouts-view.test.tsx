import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./actions", () => ({ markGivenAction: vi.fn(), unmarkGivenAction: vi.fn() }));

import { type PayoutLine, PayoutsView, type PayoutsViewProps } from "./payouts-view";

const NBSP = "\u00a0";
const line = (over: Partial<PayoutLine>): PayoutLine => ({
  orderId: "o1",
  orderNumber: 107,
  customerName: "Test User",
  payoutKop: 114300,
  dueKop: 114300,
  givenKop: 0,
  isGiven: false,
  paid: true,
  cancelled: false,
  payoutBelowThreshold: false,
  restKop: 0,
  ...over,
});
const base: PayoutsViewProps = { owedKop: 114300, debtKop: 0, pendingKop: 0, due: [line({})], pending: [], adjustments: [] };
const html = (over: Partial<PayoutsViewProps> = {}) => renderToStaticMarkup(<PayoutsView {...base} {...over} />).replaceAll(NBSP, " ");

describe("PayoutsView", () => {
  it("default: the amount still owed to the father and a row per paid order with its status", () => {
    const out = html();
    expect(out).toContain("Належить Батькові");
    expect(out).toContain("1 143,00 ₴");
    expect(out).toContain("#107");
    expect(out).toContain("Test User");
    expect(out).toContain(">не віддано<");
    expect(out).toContain("Віддано");
  });

  it("AC-25 / AC-70: a given payout shows «віддано» and a way to take the mark off", () => {
    const out = html({ due: [line({ isGiven: true, givenKop: 114300 })] });
    expect(out).toContain(">віддано<");
    expect(out).toContain("Зняти відмітку");
  });

  it("AC-27: payouts of unpaid orders are listed apart as expected and are not the amount owed", () => {
    const out = html({ pending: [line({ orderId: "o2", orderNumber: 108, payoutKop: 60000, dueKop: 0, paid: false })], pendingKop: 60000 });
    expect(out).toContain("Очікувані");
    expect(out).toContain("#108");
    expect(out).toContain("чекає оплати");
    expect(out).toContain("600,00 ₴");
    expect(out.indexOf("Очікувані")).toBeGreaterThan(out.indexOf("Належить Батькові"));
  });

  it("AC-69: an expected payout still offers «Віддано», so the refusal can explain itself", () => {
    const out = html({ due: [], pending: [line({ orderId: "o2", paid: false, dueKop: 0 })] });
    expect(out).toContain("Віддано");
  });

  it("zero-payout: a payout of 0 comes with the warning and cannot be given", () => {
    const out = html({ due: [line({ payoutKop: 0, dueKop: 0, payoutBelowThreshold: true })] });
    expect(out).toContain("0,00 ₴");
    expect(out).toContain("прибуток замовлення менший за 100 грн");
    expect(out).not.toContain("Віддано");
  });

  it("AC-32 adjustment: a cancelled order whose payout was given is a separate line with the given amount and the difference", () => {
    const out = html({ adjustments: [line({ orderNumber: 103, payoutKop: 0, dueKop: 0, givenKop: 68100, isGiven: false, cancelled: true })] });
    expect(out).toContain("Коригування");
    expect(out).toContain("#103");
    expect(out).toContain("скасовано");
    expect(out).toContain("віддано 681,00 ₴");
    expect(out).toContain("−681,00 ₴");
  });

  it("AC-54 / AC-57 adjustment reasons: unmarked as paid, or a changed amount", () => {
    const unpaid = html({ adjustments: [line({ paid: false, dueKop: 0, givenKop: 68100 })] });
    expect(unpaid).toContain("оплату знято");
    const changed = html({ adjustments: [line({ dueKop: 49500, givenKop: 68100 })] });
    expect(changed).toContain("суму змінено");
    expect(changed).toContain("−186,00 ₴");
  });

  it("AC-32 / AC-50 debt: shown as its own line with the note that new payouts repay it by themselves", () => {
    const out = html({ owedKop: 0, debtKop: 68100 });
    expect(out).toContain("Борг Батька");
    expect(out).toContain("681,00 ₴");
    expect(out).toContain("Гаситься автоматично з нових виплат");
  });

  it("no debt, no debt line", () => {
    expect(html()).not.toContain("Борг Батька");
  });

  it("empty: no payouts at all", () => {
    const out = html({ owedKop: 0, due: [], pending: [], adjustments: [] });
    expect(out).toContain("Виплат ще немає");
  });

  it("AC-28: nothing in the view depends on who is signed in", () => {
    expect(html()).toBe(html());
    expect(PayoutsView.length).toBe(1); // a single props argument: no account, no role
  });

  it("review G11: a zero payout without the below-threshold flag (profit exactly 100 UAH or imported) carries no warning", () => {
    const out = html({ due: [line({ payoutKop: 0, dueKop: 0, payoutBelowThreshold: false })] });
    expect(out).not.toContain("прибуток замовлення менший за 100 грн");
  });

  it("review G1 (AC-57): a given payout whose due grew shows what is still owed and offers to give the rest", () => {
    const out = html({ due: [line({ dueKop: 86700, payoutKop: 86700, givenKop: 68100, isGiven: true, restKop: 18600 })] });
    expect(out).toContain("ще належить");
    expect(out).toContain("186,00 ₴");
    expect(out).toContain("Віддати решту");
    expect(out).toContain("Зняти відмітку");
  });

  it("review R1 (AC-50): a given row whose rest was covered by the debt shows no «ще належить» and no «Віддати решту»", () => {
    const out = html({ due: [line({ dueKop: 78100, payoutKop: 78100, givenKop: 10000, isGiven: true, restKop: 0 })] });
    expect(out).not.toContain("ще належить");
    expect(out).not.toContain("Віддати решту");
    expect(out).toContain("Зняти відмітку");
  });

  it("review R1 (AC-71): a not-given row that already holds cash says how much was given", () => {
    const out = html({ due: [line({ dueKop: 86700, payoutKop: 86700, givenKop: 68100, isGiven: false, restKop: 18600 })] });
    const text = out.replace(/<[^>]+>/g, "");
    expect(text).toContain("вже віддано 681,00 ₴, лишилось 186,00 ₴");
  });

  it("review G1 (AC-70): an adjustment of a payable order keeps a way to take the mark off", () => {
    const out = html({ adjustments: [line({ dueKop: 49500, givenKop: 68100, isGiven: true })] });
    expect(out).toContain("Зняти відмітку");
  });

  it("review R1 (AC-70): the undo button is shown only for a given, paid and live adjustment", () => {
    expect(html({ adjustments: [line({ dueKop: 0, givenKop: 68100, isGiven: false, paid: false })] })).not.toContain("Зняти відмітку");
    expect(html({ adjustments: [line({ dueKop: 49500, givenKop: 68100, isGiven: true, paid: true })] })).toContain("Зняти відмітку");
    expect(html({ adjustments: [line({ dueKop: 0, givenKop: 68100, isGiven: true, paid: false })] })).not.toContain("Зняти відмітку");
  });

  it("review G1: an adjustment of a cancelled order has no action", () => {
    const out = html({ adjustments: [line({ dueKop: 0, givenKop: 68100, cancelled: true })] });
    expect(out).not.toContain("Зняти відмітку");
  });
});
