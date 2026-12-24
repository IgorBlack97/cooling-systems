import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createInventoryService } from "../src/modules/inventory/app";
import { createPayoutsService } from "../src/modules/payouts/app";
import { createCancelOrderService } from "../src/modules/orders/app/cancel-order";
import { createOrderStatusService } from "../src/modules/orders/app/change-status";
import { createOrdersWriteService } from "../src/modules/orders/app/write";
import { AppError } from "../src/shared/errors";
import { assertBatchInvariant, seedComponent, seedStore } from "./helpers/inventory-fixtures";
import { seedOrderRow, seedSourceRow } from "./helpers/orders-fixtures";
import { makeTestDb, type TestDb } from "./helpers/test-db";

describe("cancel order and loss", () => {
  let t: TestDb;
  const clock = () => new Date("2026-12-24T12:00:00.000Z");
  const write = () => createOrdersWriteService({ db: t.db, now: clock });
  const status = () => createOrderStatusService({ db: t.db, now: clock });
  const cancel = () => createCancelOrderService({ db: t.db, now: clock });
  const inv = () => createInventoryService({ db: t.db, now: clock });
  const pay = () => createPayoutsService({ db: t.db, now: clock });

  beforeEach(() => {
    t = makeTestDb();
    seedComponent(t.db, "fan", "Кулер");
    seedComponent(t.db, "ctl", "Контролер");
    seedComponent(t.db, "psu", "Блок живлення");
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
  const batch = (componentId: string, quantity: number, unitPriceKop: number, purchaseDate = "2026-12-01") =>
    inv().addBatch({ componentId, storeId: "shop", purchaseDate, quantity, unitPriceKop }).batchId;
  const row = (id: string) => t.db.$client.prepare("SELECT * FROM orders WHERE id = ?").get(id) as Record<string, number | string | null>;
  const payoutRow = (orderId: string) =>
    t.db.$client.prepare("SELECT due_kop AS due, given_kop AS given, is_given AS isGiven FROM payouts WHERE order_id = ?").get(orderId) as {
      due: number;
      given: number;
      isGiven: number;
    };
  const remaining = (componentId: string) => inv().getStock().components.find((c) => c.componentId === componentId)!.batches.map((b) => b.remaining);

  describe("AC-29 cancelling a shipped order", () => {
    it("returns 3 fans, controller and PSU to the same batches, zeroes money and keeps the number", () => {
      batch("fan", 2, 8500);
      batch("fan", 5, 9500, "2026-12-05");
      batch("ctl", 2, 20000);
      batch("psu", 2, 30000);
      const { orderId, orderNumber } = write().createOrder({
        sourceId: "prom",
        items: [{ componentId: "fan", quantity: 3 }, { componentId: "ctl", quantity: 1 }, { componentId: "psu", quantity: 1 }],
        printWeight: "0",
        saleAmount: "3000",
      });
      status().setDelivery(orderId, "shipped", "T1");
      expect(remaining("fan")).toEqual([0, 4]);

      cancel().cancelOrder(orderId);

      expect(remaining("fan")).toEqual([2, 5]);
      expect(remaining("ctl")).toEqual([2]);
      expect(remaining("psu")).toEqual([2]);
      expect(t.db.$client.prepare("SELECT batch_id FROM allocations WHERE order_id = ? AND released_at IS NULL").all(orderId)).toEqual([]);
      expect(row(orderId)).toMatchObject({ net_profit_kop: 0, payout_kop: 0, order_number: orderNumber, delivery_status: "shipped", tracking_number: "T1" });
      expect(row(orderId).cancelled_at).toBe("2026-12-24T12:00:00.000Z");
    });

    it("never reuses the number of a cancelled order", () => {
      batch("fan", 5, 100);
      const first = write().createOrder({ sourceId: "prom", items: [{ componentId: "fan", quantity: 1 }], printWeight: "0", saleAmount: "10" });
      cancel().cancelOrder(first.orderId);
      expect(write().createOrder({ sourceId: "prom", items: [{ componentId: "fan", quantity: 1 }], printWeight: "0", saleAmount: "10" }).orderNumber).toBe(first.orderNumber + 1);
    });

    it("cancels a received order too", () => {
      batch("fan", 2, 100);
      const { orderId } = write().createOrder({ sourceId: "prom", items: [{ componentId: "fan", quantity: 2 }], printWeight: "0", saleAmount: "10" });
      status().setDelivery(orderId, "shipped");
      status().setDelivery(orderId, "received");
      cancel().cancelOrder(orderId);
      expect(remaining("fan")).toEqual([2]);
    });
  });

  describe("AC-32 given payout", () => {
    it("zeroes due, keeps given 681 and shows the father's debt instead of shrinking silently", () => {
      batch("fan", 1, 80000);
      const { orderId } = write().createOrder({ sourceId: "prom", items: [{ componentId: "fan", quantity: 1 }], printWeight: "0", saleAmount: "1700" });
      status().setDelivery(orderId, "shipped");
      status().setPayment(orderId, true);
      pay().markGiven({ orderId, payoutKop: row(orderId).payout_kop as number, paid: true, cancelled: false });
      expect(payoutRow(orderId)).toEqual({ due: 68100, given: 68100, isGiven: 1 });

      cancel().cancelOrder(orderId);

      expect(payoutRow(orderId)).toMatchObject({ due: 0, given: 68100 });
      const view = pay().getPayouts([{ orderId, payoutKop: 0, paid: true, cancelled: true }]);
      expect(view.balance).toEqual({ balanceKop: -68100, owedKop: 0, debtKop: 68100 });
      expect(view.adjustments.map((r) => r.orderId)).toEqual([orderId]);
    });

    it("an unpaid order cancels with a zero payout and no adjustment", () => {
      batch("fan", 1, 100);
      const { orderId } = write().createOrder({ sourceId: "prom", items: [{ componentId: "fan", quantity: 1 }], printWeight: "0", saleAmount: "1700" });
      cancel().cancelOrder(orderId);
      expect(payoutRow(orderId)).toEqual({ due: 0, given: 0, isGiven: 0 });
    });
  });

  describe("AC-52 imported orders", () => {
    it("blocks cancelling and changes nothing", () => {
      seedOrderRow(t.db, { id: "imp", number: 5, sourceId: "prom", origin: "imported", paid: true, saleKop: 100000, netKop: 51000, payoutKop: 50000 });
      const before = row("imp");
      expect(errorOf(() => cancel().cancelOrder("imp")).code).toBe("order.imported_locked");
      expect(row("imp")).toEqual(before);
    });
  });

  describe("guards", () => {
    it("a second cancel is refused and changes nothing", () => {
      batch("fan", 1, 100);
      const { orderId } = write().createOrder({ sourceId: "prom", items: [{ componentId: "fan", quantity: 1 }], printWeight: "0", saleAmount: "10" });
      cancel().cancelOrder(orderId);
      const before = row(orderId);
      expect(errorOf(() => cancel().cancelOrder(orderId)).code).toBe("order.cancelled");
      expect(row(orderId)).toEqual(before);
    });

    it("an unknown order is reported", () => {
      expect(errorOf(() => cancel().cancelOrder("nope")).code).toBe("order.not_found");
      expect(errorOf(() => cancel().setLoss("nope", "10")).code).toBe("order.not_found");
    });

    it("a cancelled order cannot be edited or have its statuses changed", () => {
      batch("fan", 1, 100);
      const { orderId } = write().createOrder({ sourceId: "prom", items: [{ componentId: "fan", quantity: 1 }], printWeight: "0", saleAmount: "10" });
      cancel().cancelOrder(orderId);
      expect(errorOf(() => write().updateOrder(orderId, { trackingNumber: "x" })).code).toBe("order.cancelled");
      expect(errorOf(() => status().setPayment(orderId, true)).code).toBe("order.cancelled");
    });
  });

  describe("AC-33 loss of a cancelled order", () => {
    const cancelled = () => {
      batch("fan", 1, 100);
      const { orderId } = write().createOrder({ sourceId: "prom", items: [{ componentId: "fan", quantity: 1 }], printWeight: "0", saleAmount: "1700" });
      cancel().cancelOrder(orderId);
      return orderId;
    };

    it("saves 150 UAH, can change it later, and touches neither payout nor balance", () => {
      const orderId = cancelled();
      const payoutBefore = payoutRow(orderId);
      cancel().setLoss(orderId, "150");
      expect(row(orderId).loss_kop).toBe(15000);
      cancel().setLoss(orderId, "99,50");
      expect(row(orderId).loss_kop).toBe(9950);
      expect(payoutRow(orderId)).toEqual(payoutBefore);
      expect(row(orderId)).toMatchObject({ net_profit_kop: 0, payout_kop: 0 });
      expect(pay().getPayouts([{ orderId, payoutKop: 0, paid: false, cancelled: true }]).balance).toEqual({ balanceKop: 0, owedKop: 0, debtKop: 0 });
    });

    it("allows zero and clearing the loss", () => {
      const orderId = cancelled();
      cancel().setLoss(orderId, "0");
      expect(row(orderId).loss_kop).toBe(0);
      cancel().setLoss(orderId, "");
      expect(row(orderId).loss_kop).toBeNull();
    });

    it.each(["abc", "-1", "1,234", "1e3"])("rejects %j", (raw) => {
      const orderId = cancelled();
      expect(errorOf(() => cancel().setLoss(orderId, raw)).code).toBe("validation.loss");
      expect(row(orderId).loss_kop).toBeNull();
    });

    it("is only for a cancelled order", () => {
      batch("fan", 1, 100);
      const { orderId } = write().createOrder({ sourceId: "prom", items: [{ componentId: "fan", quantity: 1 }], printWeight: "0", saleAmount: "10" });
      expect(errorOf(() => cancel().setLoss(orderId, "10")).code).toBe("order.not_cancelled");
      expect(row(orderId).loss_kop).toBeNull();
    });
  });
});
