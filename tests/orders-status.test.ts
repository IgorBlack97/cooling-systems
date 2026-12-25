import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createInventoryService } from "../src/modules/inventory/app";
import { createPayoutsService } from "../src/modules/payouts/app";
import { createOrdersWriteService } from "../src/modules/orders/app/write";
import { createOrderStatusService } from "../src/modules/orders/app/change-status";
import { createCancelOrderService } from "../src/modules/orders/app/cancel-order";
import { AppError } from "../src/shared/errors";
import { assertBatchInvariant, seedComponent, seedStore } from "./helpers/inventory-fixtures";
import { seedOrderRow, seedSourceRow } from "./helpers/orders-fixtures";
import { makeTestDb, type TestDb } from "./helpers/test-db";

describe("order status changes", () => {
  let t: TestDb;
  const clock = () => new Date("2026-12-24T12:00:00.000Z");
  const write = () => createOrdersWriteService({ db: t.db, now: clock });
  const status = () => createOrderStatusService({ db: t.db, now: clock });
  const inv = () => createInventoryService({ db: t.db, now: clock });
  const pay = () => createPayoutsService({ db: t.db, now: clock });

  beforeEach(() => {
    t = makeTestDb();
    seedComponent(t.db, "fan", "Кулер");
    seedStore(t.db, "shop");
    seedSourceRow(t.db, "prom", "Prom");
  });
  afterEach(() => {
    assertBatchInvariant(t.db);
    t.cleanup();
  });

  const errorOf = (fn: () => unknown): AppError => {
    try {
      fn();
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      return e as AppError;
    }
    throw new Error("expected an AppError");
  };
  const create = (unitPriceKop = 80000, saleAmount = "1700") => {
    inv().addBatch({ componentId: "fan", storeId: "shop", purchaseDate: "2026-12-01", quantity: 2, unitPriceKop });
    return write().createOrder({ sourceId: "prom", items: [{ componentId: "fan", quantity: 1 }], printWeight: "0", saleAmount });
  };
  const row = (id: string) => t.db.$client.prepare("SELECT * FROM orders WHERE id = ?").get(id) as Record<string, number | string | null>;
  const payoutRow = (orderId: string) =>
    t.db.$client.prepare("SELECT due_kop AS due, given_kop AS given, is_given AS isGiven FROM payouts WHERE order_id = ?").get(orderId) as {
      due: number;
      given: number;
      isGiven: number;
    };
  const fact = (id: string, paid: boolean) => ({ orderId: id, payoutKop: row(id).payout_kop as number, paid, cancelled: false });

  describe("AC-20 / AC-72 delivery", () => {
    it("shipping with a tracking number keeps payment unpaid", () => {
      const { orderId } = create();
      status().setDelivery(orderId, "shipped", " 2045 ");
      expect(row(orderId)).toMatchObject({ delivery_status: "shipped", tracking_number: "2045", payment_status: "unpaid" });
      expect(payoutRow(orderId).due).toBe(0);
    });

    it("accepts shipped then received without a tracking number", () => {
      const { orderId } = create();
      status().setDelivery(orderId, "shipped");
      status().setDelivery(orderId, "received");
      expect(row(orderId)).toMatchObject({ delivery_status: "received", tracking_number: null });
    });

    it("a repeated tracking number is allowed", () => {
      const a = create();
      const b = write().createOrder({ sourceId: "prom", items: [{ componentId: "fan", quantity: 1 }], printWeight: "0", saleAmount: "1700" });
      status().setDelivery(a.orderId, "shipped", "SAME");
      status().setDelivery(b.orderId, "shipped", "SAME");
      expect(row(b.orderId).tracking_number).toBe("SAME");
    });

    it("keeps the stored tracking number when none is passed", () => {
      const { orderId } = create();
      status().setDelivery(orderId, "shipped", "T1");
      status().setDelivery(orderId, "not_shipped");
      expect(row(orderId)).toMatchObject({ delivery_status: "not_shipped", tracking_number: "T1" });
    });
  });

  describe("AC-24 / AC-56 guards", () => {
    it("blocks received before shipped", () => {
      const { orderId } = create();
      expect(errorOf(() => status().setDelivery(orderId, "received")).code).toBe("order.not_shipped");
      expect(row(orderId).delivery_status).toBe("not_shipped");
    });

    it("blocks undoing shipped or unpaid on a received order", () => {
      const { orderId } = create();
      status().setPayment(orderId, true);
      status().setDelivery(orderId, "shipped");
      status().setDelivery(orderId, "received");
      expect(errorOf(() => status().setDelivery(orderId, "shipped")).code).toBe("order.received_locked");
      expect(errorOf(() => status().setDelivery(orderId, "not_shipped")).code).toBe("order.received_locked");
      expect(errorOf(() => status().setPayment(orderId, false)).code).toBe("order.received_locked");
      expect(row(orderId)).toMatchObject({ delivery_status: "received", payment_status: "paid" });
    });

    it("refuses a cancelled or unknown order", () => {
      seedOrderRow(t.db, { id: "c1", number: 3, sourceId: "prom", cancelled: true });
      expect(errorOf(() => status().setPayment("c1", true)).code).toBe("order.cancelled");
      expect(errorOf(() => status().setDelivery("c1", "shipped")).code).toBe("order.cancelled");
      expect(errorOf(() => status().setPayment("nope", true)).code).toBe("order.not_found");
    });

    it("an unchanged status is a harmless no-op", () => {
      const { orderId } = create();
      status().setPayment(orderId, false);
      status().setDelivery(orderId, "not_shipped");
      expect(row(orderId)).toMatchObject({ payment_status: "unpaid", delivery_status: "not_shipped" });
    });
  });

  describe("AC-55 undoing shipped", () => {
    it("keeps the tracking number and the order can be edited and cancelled again", () => {
      const { orderId } = create();
      status().setDelivery(orderId, "shipped", "T9");
      expect(errorOf(() => write().updateOrder(orderId, { printWeight: "5" })).code).toBe("order.shipped_locked");
      status().setDelivery(orderId, "not_shipped");
      write().updateOrder(orderId, { printWeight: "5" });
      expect(row(orderId)).toMatchObject({ tracking_number: "T9", print_weight_dg: 50 });
      // «cancelled again»: after undoing «shipped» and editing, the order really can be cancelled, and the stock comes back.
      createCancelOrderService({ db: t.db, now: clock }).cancelOrder(orderId);
      expect(row(orderId).cancelled_at).not.toBeNull();
      expect(inv().getStock().components.find((c) => c.componentId === "fan")!.remaining).toBe(2);
    });
  });

  describe("AC-54 / AC-71 payment and the payout", () => {
    it("marking paid makes the payout due", () => {
      const { orderId } = create();
      status().setPayment(orderId, true);
      expect(payoutRow(orderId)).toMatchObject({ due: row(orderId).payout_kop, given: 0, isGiven: 0 });
    });

    it("unmarking a given payout zeroes due, resets the flag and leaves 681 as a separate line", () => {
      const { orderId } = create();
      status().setPayment(orderId, true);
      pay().markGiven(fact(orderId, true));
      expect(payoutRow(orderId)).toEqual({ due: 68100, given: 68100, isGiven: 1 });

      status().setPayment(orderId, false);
      expect(row(orderId).payment_status).toBe("unpaid");
      expect(payoutRow(orderId)).toEqual({ due: 0, given: 68100, isGiven: 0 });
      const view = pay().getPayouts([fact(orderId, false)]);
      expect(view.balance).toEqual({ balanceKop: -68100, owedKop: 0, debtKop: 68100 });
      expect(view.adjustments.map((r) => r.orderId)).toEqual([orderId]);
    });

    it("marking paid again: not given, due 681 again, the amount still owed is 0", () => {
      const { orderId } = create();
      status().setPayment(orderId, true);
      pay().markGiven(fact(orderId, true));
      status().setPayment(orderId, false);
      status().setPayment(orderId, true);
      expect(payoutRow(orderId)).toEqual({ due: 68100, given: 68100, isGiven: 0 });
      const view = pay().getPayouts([fact(orderId, true)]);
      expect(view.balance).toMatchObject({ balanceKop: 0, owedKop: 0, debtKop: 0 });
    });
  });

  describe("AC-51 imported orders", () => {
    it("changes statuses like a new order and never recalculates the stored money", () => {
      seedOrderRow(t.db, { id: "imp", number: 5, sourceId: "prom", origin: "imported", saleKop: 100000, netKop: 51000, payoutKop: 50000 });
      t.db.$client.prepare("UPDATE orders SET cost_kop = 42000, delivery_status = 'shipped' WHERE id = 'imp'").run();
      const before = row("imp");
      status().setPayment("imp", true);
      expect(payoutRow("imp")).toMatchObject({ due: 50000, isGiven: 0 });
      pay().markGiven(fact("imp", true));
      expect(payoutRow("imp")).toMatchObject({ due: 50000, given: 50000, isGiven: 1 });
      const after = row("imp");
      expect(after).toMatchObject({
        payment_status: "paid",
        cost_kop: before.cost_kop,
        tax_coeff_hundredths: before.tax_coeff_hundredths,
        payout_kop: before.payout_kop,
        net_profit_kop: before.net_profit_kop,
      });
    });
  });
});
