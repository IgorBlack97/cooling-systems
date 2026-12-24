import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCatalogService, createInventoryService } from "../src/modules/inventory/app";
import { createCancelOrderService } from "../src/modules/orders/app/cancel-order";
import { createOrderStatusService } from "../src/modules/orders/app/change-status";
import { createOrdersReadService } from "../src/modules/orders/app/read";
import { createSettingsService } from "../src/modules/orders/app/settings";
import { createOrderSourcesService } from "../src/modules/orders/app/sources";
import { createOrdersWriteService } from "../src/modules/orders/app/write";
import { createPayoutsService } from "../src/modules/payouts/app";
import { AppError } from "../src/shared/errors";
import { allocationsOf, assertInvariants, remainingByBatch } from "./helpers/assert-invariants";
import { makeTestDb, type TestDb } from "./helpers/test-db";

/** QG-1: after every step of a scenario that touches stock or money, the three invariants hold. */
describe("invariants over scenario sequences", () => {
  let t: TestDb;
  const clock = () => new Date("2026-12-24T12:00:00.000Z");
  const catalog = () => createCatalogService({ db: t.db, now: clock });
  const inventory = () => createInventoryService({ db: t.db, now: clock });
  const write = () => createOrdersWriteService({ db: t.db, now: clock });
  const read = () => createOrdersReadService({ db: t.db });
  const status = () => createOrderStatusService({ db: t.db, now: clock });
  const cancel = () => createCancelOrderService({ db: t.db, now: clock });
  const payouts = () => createPayoutsService({ db: t.db, now: clock });

  let source: string;
  let fan: string;
  let controller: string;
  let psu: string;
  let batchA: string; // fans, older, 2 pieces at 85,00
  let batchB: string; // fans, newer, 8 pieces at 95,00
  let batchC: string; // controllers, 3 at 200,00
  let batchD: string; // power supplies, 3 at 300,00

  beforeEach(() => {
    t = makeTestDb();
    createSettingsService({ db: t.db, now: clock }).saveSettings({ taxCoeff: "0.93", pricePerGram: "0.60" });
    const store = catalog().createStore({ name: "Prom" }).id;
    source = createOrderSourcesService({ db: t.db, now: clock }).createSource({ name: "ОЛХ" }).id;
    fan = catalog().createComponent({ name: "Кулер" }).id;
    controller = catalog().createComponent({ name: "Контролер" }).id;
    psu = catalog().createComponent({ name: "Блок живлення" }).id;
    const batch = (componentId: string, quantity: number, unitPriceKop: number, purchaseDate: string) =>
      inventory().addBatch({ componentId, storeId: store, purchaseDate, quantity, unitPriceKop }).batchId;
    batchA = batch(fan, 2, 8500, "2026-12-01");
    batchB = batch(fan, 8, 9500, "2026-12-05");
    batchC = batch(controller, 3, 20000, "2026-12-02");
    batchD = batch(psu, 3, 30000, "2026-12-03");
    assertInvariants(t.db);
  });
  afterEach(() => t.cleanup());

  const order = (items: { componentId: string; quantity: number }[], saleAmount = "1000", weight = "0") =>
    write().createOrder({ sourceId: source, items, printWeight: weight, saleAmount });
  const fact = (orderId: string) => {
    const o = read().getOrder(orderId);
    return { orderId, payoutKop: o.payoutKop, paid: o.paymentStatus === "paid", cancelled: o.cancelledAt !== null };
  };
  const errorOf = (fn: () => unknown): AppError => {
    try {
      fn();
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      return e as AppError;
    }
    throw new Error("expected an AppError");
  };

  it("create → change the kit → cancel → create again", () => {
    const first = order([{ componentId: fan, quantity: 4 }], "1000", "120");
    assertInvariants(t.db);
    expect(allocationsOf(t.db, first.orderId)).toEqual({ [batchA]: 2, [batchB]: 2 });

    write().updateOrder(first.orderId, { items: [{ componentId: fan, quantity: 3 }, { componentId: controller, quantity: 1 }] });
    assertInvariants(t.db);
    expect(allocationsOf(t.db, first.orderId)).toEqual({ [batchA]: 2, [batchB]: 1, [batchC]: 1 });

    cancel().cancelOrder(first.orderId);
    assertInvariants(t.db);

    const second = order([{ componentId: fan, quantity: 2 }]);
    assertInvariants(t.db);
    expect(second.orderNumber).toBe(first.orderNumber + 1); // the cancelled number is not reused
    expect(allocationsOf(t.db, second.orderId)).toEqual({ [batchA]: 2 });
  });

  it("AC-21: cancelling an order that drew from two batches returns the pieces to exactly those batches", () => {
    const before = remainingByBatch(t.db);
    const placed = order([{ componentId: fan, quantity: 4 }]);
    expect(allocationsOf(t.db, placed.orderId)).toEqual({ [batchA]: 2, [batchB]: 2 });
    expect(remainingByBatch(t.db)).toMatchObject({ [batchA]: 0, [batchB]: 6 });

    cancel().cancelOrder(placed.orderId);
    assertInvariants(t.db);
    expect(remainingByBatch(t.db)).toEqual(before);
    expect(allocationsOf(t.db, placed.orderId)).toEqual({}); // released, not deleted
    const released = t.db.$client.prepare("SELECT count(*) AS n FROM allocations WHERE order_id = ? AND released_at IS NOT NULL").get(placed.orderId) as { n: number };
    expect(released.n).toBe(2);
  });

  it("AC-21: a new kit is allocated FIFO from scratch and the cost and profit are recomputed", () => {
    const placed = order([{ componentId: fan, quantity: 4 }]);
    const costBefore = read().getOrder(placed.orderId).costKop;
    expect(costBefore).toBe(2 * 8500 + 2 * 9500);

    write().updateOrder(placed.orderId, { items: [{ componentId: fan, quantity: 3 }] });
    assertInvariants(t.db);
    expect(allocationsOf(t.db, placed.orderId)).toEqual({ [batchA]: 2, [batchB]: 1 });
    expect(read().getOrder(placed.orderId)).toMatchObject({ costKop: 2 * 8500 + 9500, netProfitKop: 93000 - (2 * 8500 + 9500) });
  });

  it("AC-29: cancelling a shipped order with three fans, a controller and a power supply returns them to the same batches and zeroes the money", () => {
    const before = remainingByBatch(t.db);
    const placed = order([{ componentId: fan, quantity: 3 }, { componentId: controller, quantity: 1 }, { componentId: psu, quantity: 1 }], "2000");
    status().setDelivery(placed.orderId, "shipped");
    status().setPayment(placed.orderId, true);
    assertInvariants(t.db);
    expect(allocationsOf(t.db, placed.orderId)).toEqual({ [batchA]: 2, [batchB]: 1, [batchC]: 1, [batchD]: 1 });
    expect(read().getOrder(placed.orderId).payoutKop).toBeGreaterThan(0);

    cancel().cancelOrder(placed.orderId);
    assertInvariants(t.db);
    expect(remainingByBatch(t.db)).toEqual(before);
    expect(read().getOrder(placed.orderId)).toMatchObject({ netProfitKop: 0, payoutKop: 0 });
    expect(read().getOrder(placed.orderId).cancelledAt).not.toBeNull();
    const next = order([{ componentId: controller, quantity: 1 }]);
    expect(next.orderNumber).toBe(placed.orderNumber + 1);
  });

  it("paid → unpaid → paid again keeps the payout in step with the order", () => {
    const placed = order([{ componentId: controller, quantity: 1 }], "1000");
    const payoutKop = read().getOrder(placed.orderId).payoutKop;
    expect(payoutKop).toBe(93000 - 20000 - 10000);
    const dueOf = () => (t.db.$client.prepare("SELECT due_kop AS d FROM payouts WHERE order_id = ?").get(placed.orderId) as { d: number }).d;

    status().setPayment(placed.orderId, true);
    assertInvariants(t.db);
    expect(dueOf()).toBe(payoutKop);

    status().setPayment(placed.orderId, false);
    assertInvariants(t.db);
    expect(dueOf()).toBe(0);

    status().setPayment(placed.orderId, true);
    assertInvariants(t.db);
    expect(dueOf()).toBe(payoutKop);
  });

  it("AC-50: given → cancelled (debt) → a new payout is offset by the debt", () => {
    const one = order([{ componentId: controller, quantity: 1 }], "1000");
    status().setPayment(one.orderId, true);
    payouts().markGiven(fact(one.orderId));
    assertInvariants(t.db);
    const payoutKop = read().getOrder(one.orderId).payoutKop;

    cancel().cancelOrder(one.orderId);
    assertInvariants(t.db);
    const rows = () => read().listOrders({}).map((o) => fact(o.id));
    expect(payouts().getPayouts(rows()).balance).toEqual({ balanceKop: -payoutKop, owedKop: 0, debtKop: payoutKop });

    const two = order([{ componentId: controller, quantity: 1 }], "1000"); // the same payout again
    status().setPayment(two.orderId, true);
    assertInvariants(t.db);
    payouts().markGiven(fact(two.orderId));
    assertInvariants(t.db);

    const overview = payouts().getPayouts(rows());
    expect(overview.balance).toEqual({ balanceKop: 0, owedKop: 0, debtKop: 0 });
    const given = (t.db.$client.prepare("SELECT given_kop AS g FROM payouts WHERE order_id = ?").get(two.orderId) as { g: number }).g;
    expect(given).toBe(0); // the whole payout went to repay the debt, nothing is handed over
  });

  it("a kit that does not fit changes nothing: the transaction rolls back and every invariant holds", () => {
    const placed = order([{ componentId: fan, quantity: 4 }]);
    const snapshot = { money: read().getOrder(placed.orderId), allocations: allocationsOf(t.db, placed.orderId), remaining: remainingByBatch(t.db) };

    expect(errorOf(() => write().updateOrder(placed.orderId, { items: [{ componentId: fan, quantity: 99 }] })).code).toBe("stock.insufficient");
    assertInvariants(t.db);
    expect(read().getOrder(placed.orderId)).toEqual(snapshot.money);
    expect(allocationsOf(t.db, placed.orderId)).toEqual(snapshot.allocations);
    expect(remainingByBatch(t.db)).toEqual(snapshot.remaining);

    expect(errorOf(() => order([{ componentId: controller, quantity: 99 }])).code).toBe("stock.insufficient");
    assertInvariants(t.db);
    expect(remainingByBatch(t.db)).toEqual(snapshot.remaining);
  });

  it("a cancelled order does not count as sold and its payout is no longer due", () => {
    const placed = order([{ componentId: controller, quantity: 1 }], "1000");
    status().setPayment(placed.orderId, true);
    expect(read().getSalesTotals()).toEqual({ soldKop: 100000, paidKop: 100000 });
    cancel().cancelOrder(placed.orderId);
    assertInvariants(t.db);
    expect(read().getSalesTotals()).toEqual({ soldKop: 0, paidKop: 0 });
  });

  it("half a kopeck rounds up everywhere: 0,5 g of printing at 0,01 ₴ per gram and a coefficient of 0,93 on an odd sum", () => {
    createSettingsService({ db: t.db, now: clock }).saveSettings({ taxCoeff: "0.93", pricePerGram: "0.01" });
    const placed = order([{ componentId: controller, quantity: 1 }], "100.5", "0.5"); // print 0,005 ₴ → 1 kop; 10050 × 0,93 = 9346,5 → 9347
    assertInvariants(t.db);
    expect(read().getOrder(placed.orderId)).toMatchObject({ printCostKop: 1, costKop: 20001, netProfitKop: 9347 - 20001 });
  });

  describe("the checks themselves catch a drift", () => {
    const raw = (sql: string, ...args: unknown[]) => t.db.$client.prepare(sql).run(...args);

    it("a stored cost that differs by one kopeck from the allocations", () => {
      const placed = order([{ componentId: controller, quantity: 1 }]);
      raw("UPDATE orders SET cost_kop = cost_kop + 1 WHERE id = ?", placed.orderId);
      expect(() => assertInvariants(t.db)).toThrow();
    });

    it("a batch that sold more than it had", () => {
      const placed = order([{ componentId: controller, quantity: 1 }]);
      raw("UPDATE allocations SET quantity = 4 WHERE order_id = ?", placed.orderId);
      expect(() => assertInvariants(t.db)).toThrow();
    });

    it("a payout that no longer follows its paid order", () => {
      const placed = order([{ componentId: controller, quantity: 1 }]);
      status().setPayment(placed.orderId, true);
      raw("UPDATE payouts SET due_kop = due_kop + 1 WHERE order_id = ?", placed.orderId);
      expect(() => assertInvariants(t.db)).toThrow();
    });

    it("a cancelled order that still holds stock", () => {
      const placed = order([{ componentId: controller, quantity: 1 }]);
      cancel().cancelOrder(placed.orderId);
      raw("UPDATE allocations SET released_at = NULL WHERE order_id = ?", placed.orderId);
      expect(() => assertInvariants(t.db)).toThrow();
    });
  });
});
