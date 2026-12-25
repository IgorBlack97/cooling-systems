import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPayoutsService, type OrderFact } from "../src/modules/payouts/app/service";
import { runInTransaction } from "../src/shared/db/unit-of-work";
import { AppError } from "../src/shared/errors";
import { seedOrder } from "./helpers/inventory-fixtures";
import { makeTestDb, type TestDb } from "./helpers/test-db";

describe("payouts", () => {
  let t: TestDb;
  const clock = () => new Date("2026-12-24T12:00:00.000Z");
  const pay = () => createPayoutsService({ db: t.db, now: clock });

  beforeEach(() => {
    t = makeTestDb();
    for (let i = 1; i <= 5; i++) seedOrder(t.db, `o${i}`, i);
  });
  afterEach(() => t.cleanup());

  const fact = (orderId: string, payoutKop: number, paid: boolean, cancelled = false): OrderFact => ({ orderId, payoutKop, paid, cancelled });
  const create = (f: OrderFact) => runInTransaction(t.db, (uow) => pay().createPayout(uow, f));
  const sync = (f: OrderFact) => runInTransaction(t.db, (uow) => pay().syncDue(uow, f));
  const row = (orderId: string) =>
    t.db.$client
      .prepare("SELECT due_kop AS due, given_kop AS given, is_given AS isGiven, given_at AS givenAt FROM payouts WHERE order_id = ?")
      .get(orderId) as { due: number; given: number; isGiven: number; givenAt: string | null };
  const errorOf = (fn: () => unknown): AppError => {
    try {
      fn();
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      return e as AppError;
    }
    throw new Error("expected an AppError");
  };

  describe("AC-25 mark given", () => {
    it("records the payout as given and lowers what is still owed by that amount", () => {
      const f = fact("o1", 68100, true);
      create(f);
      expect(pay().getPayouts([f]).balance).toEqual({ balanceKop: 68100, owedKop: 68100, debtKop: 0 });
      pay().markGiven(f);
      expect(row("o1")).toEqual({ due: 68100, given: 68100, isGiven: 1, givenAt: "2026-12-24T12:00:00.000Z" });
      expect(pay().getPayouts([f]).balance.balanceKop).toBe(0);
    });
  });

  describe("AC-27 pending", () => {
    it("keeps an unpaid order's payout out of the balance and lists it apart", () => {
      const unpaid = fact("o1", 68100, false);
      const paid = fact("o2", 5000, true);
      create(unpaid);
      create(paid);
      const view = pay().getPayouts([unpaid, paid]);
      expect(view.balance.balanceKop).toBe(5000);
      expect(view.pendingKop).toBe(68100);
      expect(view.rows.find((r) => r.orderId === "o1")).toMatchObject({ kind: "pending", dueKop: 0, payoutKop: 68100 });
      expect(row("o1").due).toBe(0);
    });
  });

  describe("AC-69 not payable", () => {
    it("refuses 'given' for an unpaid order and leaves the row untouched", () => {
      const f = fact("o1", 68100, false);
      create(f);
      const err = errorOf(() => pay().markGiven(f));
      expect(err.code).toBe("payout.not_payable");
      expect(row("o1")).toMatchObject({ given: 0, isGiven: 0 });
    });
  });

  describe("AC-70 unmark", () => {
    it("returns the payout to 'not given' and to what is owed", () => {
      const f = fact("o1", 68100, true);
      create(f);
      pay().markGiven(f);
      pay().unmarkGiven(f);
      expect(row("o1")).toMatchObject({ given: 0, isGiven: 0, givenAt: null });
      expect(pay().getPayouts([f]).balance.owedKop).toBe(68100);
    });

    it("reports an unknown order", () => {
      expect(errorOf(() => pay().unmarkGiven(fact("nope", 100, true))).code).toBe("payout.not_found");
    });

    it("review R3: unmarking a mark that added no cash leaves the cash given before it (AC-54, AC-71, AC-70)", () => {
      const paid = fact("o1", 68100, true);
      create(paid);
      pay().markGiven(paid); // 681 handed over
      sync(fact("o1", 68100, false)); // payment taken off
      sync(paid); // paid again
      pay().markGiven(paid); // nothing more to hand over
      expect(row("o1")).toMatchObject({ due: 68100, given: 68100, isGiven: 1 });

      pay().unmarkGiven(paid);
      expect(row("o1")).toMatchObject({ due: 68100, given: 68100, isGiven: 0 });
      expect(pay().getPayouts([paid]).balance.balanceKop).toBe(0);
    });

    it("review R3: unmarking a «rest» that was given by mistake keeps the first payment", () => {
      const first = fact("o1", 68100, true);
      create(first);
      pay().markGiven(first);
      const grown = fact("o1", 86700, true);
      sync(grown);
      pay().markGiven(grown); // the rest, 186 UAH
      expect(row("o1")).toMatchObject({ given: 86700, isGiven: 1 });

      pay().unmarkGiven(grown);
      expect(row("o1")).toMatchObject({ given: 68100, isGiven: 0 });
      expect(pay().getPayouts([grown]).balance.balanceKop).toBe(18600);
    });

    it("review R3: unmarking a debt-offset mark returns only the real cash", () => {
      const first = fact("o1", 68100, true);
      create(first);
      pay().markGiven(first);
      const cancelled = fact("o1", 68100, true, true);
      sync(cancelled);
      const second = fact("o2", 78100, true);
      create(second);
      pay().markGiven(second); // 100 UAH cash, the rest offsets the debt
      pay().unmarkGiven(second);
      expect(row("o2")).toMatchObject({ due: 78100, given: 0, isGiven: 0 });
    });
  });

  describe("AC-32/AC-54/AC-71 unpaying and paying again", () => {
    it("turns a given payout into a separate debt line when the order is unpaid", () => {
      const paid = fact("o1", 68100, true);
      create(paid);
      pay().markGiven(paid);
      const unpaid = fact("o1", 68100, false);
      sync(unpaid);
      expect(row("o1")).toMatchObject({ due: 0, given: 68100, isGiven: 0 });
      const view = pay().getPayouts([unpaid]);
      expect(view.balance).toEqual({ balanceKop: -68100, owedKop: 0, debtKop: 68100 });
      expect(view.adjustments.map((r) => r.orderId)).toEqual(["o1"]);
      expect(view.rows[0].kind).toBe("adjustment");
    });

    it("cancelling does the same as unpaying: due 0, given kept (AC-32)", () => {
      const paid = fact("o1", 68100, true);
      create(paid);
      pay().markGiven(paid);
      const cancelled = fact("o1", 68100, true, true);
      sync(cancelled);
      expect(row("o1")).toMatchObject({ due: 0, given: 68100, isGiven: 0 });
      expect(pay().getPayouts([cancelled]).balance.debtKop).toBe(68100);
    });

    it("paying again restores due and the earlier given amount is credited, nothing more is owed (AC-71)", () => {
      const paid = fact("o1", 68100, true);
      create(paid);
      pay().markGiven(paid);
      sync(fact("o1", 68100, false));
      sync(paid);
      expect(row("o1")).toMatchObject({ due: 68100, given: 68100, isGiven: 0 });
      const view = pay().getPayouts([paid]);
      expect(view.balance.balanceKop).toBe(0);
      expect(view.rows[0].kind).toBe("due");
    });

    it("does not touch the given amount when only the payout amount changes", () => {
      const f = fact("o1", 68100, true);
      create(f);
      pay().markGiven(f);
      sync(fact("o1", 70000, true));
      expect(row("o1")).toMatchObject({ due: 70000, given: 68100, isGiven: 1 });
    });
  });

  describe("review G1: the father's debt survives mark/unmark", () => {
    it("does not erase another order's debt when a re-paid order is marked given again (AC-71, AC-32)", () => {
      const a = fact("o1", 68100, true);
      const c = fact("o2", 50000, true);
      create(a);
      create(c);
      pay().markGiven(a);
      pay().markGiven(c);
      const cancelledC = fact("o2", 50000, true, true);
      sync(cancelledC);
      sync(fact("o1", 68100, false));
      sync(a);
      pay().markGiven(a);
      expect(row("o1")).toMatchObject({ due: 68100, given: 68100, isGiven: 1 });
      expect(pay().getPayouts([a, cancelledC]).balance.balanceKop).toBe(-50000);
    });

    it("hands over only the missing cash after the sale price was raised (AC-57)", () => {
      const f = fact("o1", 68100, true);
      create(f);
      pay().markGiven(f);
      const raised = fact("o1", 86700, true);
      sync(raised);
      expect(pay().getPayouts([raised]).balance.balanceKop).toBe(18600);
      pay().markGiven(raised);
      expect(row("o1")).toMatchObject({ due: 86700, given: 86700, isGiven: 1 });
      expect(pay().getPayouts([raised]).balance.balanceKop).toBe(0);
    });

    it("refuses to unmark a payout of a cancelled order from a stale screen (AC-32, AC-54)", () => {
      const f = fact("o1", 68100, true);
      create(f);
      pay().markGiven(f);
      const cancelled = fact("o1", 68100, true, true);
      sync(cancelled);
      expect(errorOf(() => pay().unmarkGiven(cancelled)).code).toBe("payout.not_payable");
      expect(row("o1")).toMatchObject({ due: 0, given: 68100 });
      expect(pay().getPayouts([cancelled]).balance.debtKop).toBe(68100);
    });

    it("refuses to unmark a payout that was never given", () => {
      const f = fact("o1", 68100, true);
      create(f);
      expect(errorOf(() => pay().unmarkGiven(f)).code).toBe("payout.not_given");
    });
  });

  describe("AC-50 debt is offset by a new payout", () => {
    it("shows 100 UAH owed and writes only the real cash when marking given", () => {
      const first = fact("o1", 68100, true);
      create(first);
      pay().markGiven(first);
      const cancelled = fact("o1", 68100, true, true);
      sync(cancelled);
      const second = fact("o2", 78100, true);
      create(second);

      expect(pay().getPayouts([cancelled, second]).balance).toEqual({ balanceKop: 10000, owedKop: 10000, debtKop: 0 });

      pay().markGiven(second);
      expect(row("o2")).toMatchObject({ due: 78100, given: 10000, isGiven: 1 });
      expect(pay().getPayouts([cancelled, second]).balance.balanceKop).toBe(0);
    });

    it("review R1: after the debt is offset nothing is left to give, the row says so", () => {
      const first = fact("o1", 68100, true);
      create(first);
      pay().markGiven(first);
      const cancelled = fact("o1", 68100, true, true);
      sync(cancelled);
      const second = fact("o2", 78100, true);
      create(second);
      const before = pay().getPayouts([cancelled, second]).rows.find((r) => r.orderId === "o2");
      expect(before?.restKop).toBe(10000); // 100 UAH of real cash is still to be handed over

      pay().markGiven(second);
      const after = pay().getPayouts([cancelled, second]).rows.find((r) => r.orderId === "o2");
      expect(after).toMatchObject({ isGiven: true, givenKop: 10000, restKop: 0 });
    });

    it("review R1: a row whose payout grew after it was given shows exactly the missing part", () => {
      const f = fact("o1", 68100, true);
      create(f);
      pay().markGiven(f);
      const grown = fact("o1", 86700, true);
      sync(grown);
      expect(pay().getPayouts([grown]).rows[0].restKop).toBe(18600);
      pay().markGiven(grown);
      expect(pay().getPayouts([grown]).rows[0].restKop).toBe(0);
    });
  });

  describe("AC-53 imported payouts", () => {
    it("counts a stored imported payout as it was saved", () => {
      t.db.$client
        .prepare("INSERT INTO payouts (id, order_id, due_kop, given_kop, is_given, given_at, created_at, updated_at) VALUES ('p-imp', 'o1', 50000, 0, 0, NULL, '2026-12-24T00:00:00.000Z', '2026-12-24T00:00:00.000Z')")
        .run();
      const imported = fact("o1", 50000, true);
      expect(pay().getPayouts([imported]).balance.owedKop).toBe(50000);
      expect(pay().getPayouts([imported]).rows[0].kind).toBe("due");
    });
  });

  describe("AC-28 same view for both accounts", () => {
    it("is computed from the data alone, so every reader gets the same result", () => {
      const f = fact("o1", 68100, true);
      const g = fact("o2", 20000, false);
      create(f);
      create(g);
      pay().markGiven(f);
      expect(pay().getPayouts([f, g])).toEqual(pay().getPayouts([f, g]));
      expect(pay().getPayouts([f, g]).rows.map((r) => [r.orderId, r.isGiven])).toEqual([
        ["o1", true],
        ["o2", false],
      ]);
    });
  });

  describe("transactions and misc", () => {
    it("is rolled back with the caller's transaction", () => {
      expect(() =>
        runInTransaction(t.db, (uow) => {
          pay().createPayout(uow, fact("o1", 100, true));
          throw new AppError("x", "boom");
        }),
      ).toThrow("boom");
      expect(t.db.$client.prepare("SELECT count(*) AS n FROM payouts").get()).toEqual({ n: 0 });
    });

    it("creates one row per order only", () => {
      create(fact("o1", 100, true));
      expect(errorOf(() => create(fact("o1", 100, true))).code).toBe("payout.exists");
    });

    it("syncDue creates the row when it is missing", () => {
      sync(fact("o3", 4000, true));
      expect(row("o3")).toMatchObject({ due: 4000, given: 0, isGiven: 0 });
    });

    it("allows marking a zero payout as given", () => {
      const f = fact("o1", 0, true);
      create(f);
      pay().markGiven(f);
      expect(row("o1")).toMatchObject({ due: 0, given: 0, isGiven: 1 });
    });

    it("marking twice changes nothing", () => {
      const f = fact("o1", 68100, true);
      create(f);
      pay().markGiven(f);
      const before = row("o1");
      pay().markGiven(f);
      expect(row("o1")).toEqual(before);
    });

    it("rejects an invalid payout amount", () => {
      expect(errorOf(() => create(fact("o1", -5, true))).code).toBe("payout.invalid_amount");
    });

    it("reports a missing payout for markGiven", () => {
      expect(errorOf(() => pay().markGiven(fact("o1", 100, true))).code).toBe("payout.not_found");
    });
  });
});
