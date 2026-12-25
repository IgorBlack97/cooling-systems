import type { Db } from "../../src/shared/db/client";
import { createCatalogService, createInventoryService } from "../../src/modules/inventory/app";
import { createCancelOrderService } from "../../src/modules/orders/app/cancel-order";
import { createOrderStatusService } from "../../src/modules/orders/app/change-status";
import { createOrderSourcesService } from "../../src/modules/orders/app/sources";
import { createSettingsService } from "../../src/modules/orders/app/settings";
import { createOrdersWriteService } from "../../src/modules/orders/app/write";
import { runInTransaction } from "../../src/shared/db/unit-of-work";

const now = () => new Date("2026-12-24T12:00:00.000Z");

/** Orders the seed creates; anything numbered above it was made by a test and is cancelled again afterwards. */
export const SEED_ORDER_COUNT = 5;

/**
 * The data of AC-34/35/36/66 for the dashboard:
 * fans 13 bought, 3 sold → 10 left; controllers 5; power supplies 2 (threshold 3); adapters exactly 3 (threshold 3).
 * Radiators for the batch choice (AC-11, AC-12): 06.12 exhausted by order №4, 07.12 has 1 left, 08.12 has 5 (order №4 is for 0,00 ₴, so the sold total does not move).
 * Orders: №1 paid 1 000,00 ₴, №2 unpaid 500,00 ₴ (same tracking number), №3 cancelled. Purchased 2 980,00 ₴; sold 1 500,00 ₴ of which 1 000,00 ₴ paid; a cancelled order of 777,00 ₴ with a loss of 150,00 ₴.
 */
export function seedDashboardData(db: Db) {
  const catalog = createCatalogService({ db, now });
  const inventory = createInventoryService({ db, now });
  const orders = createOrdersWriteService({ db, now });
  const status = createOrderStatusService({ db, now });
  const cancel = createCancelOrderService({ db, now });

  // 0,60 ₴ per gram: 120 g of printing costs 72,00 ₴ (AC-14).
  createSettingsService({ db, now }).saveSettings({ taxCoeff: "0.93", pricePerGram: "0.60" });

  const store = catalog.createStore({ name: "Prom" }).id;
  const source = createOrderSourcesService({ db, now }).createSource({ name: "ОЛХ" }).id;
  const fan = catalog.createComponent({ name: "Кулер" }).id;
  const controller = catalog.createComponent({ name: "Контролер" }).id;
  const psu = catalog.createComponent({ name: "Блок живлення", lowStockThreshold: 3 }).id;
  const adapter = catalog.createComponent({ name: "Перехідник", lowStockThreshold: 3 }).id;
  const radiator = catalog.createComponent({ name: "Радіатор" }).id;

  const batch = (componentId: string, quantity: number, unitPriceKop: number, purchaseDate: string) =>
    inventory.addBatch({ componentId, storeId: store, purchaseDate, quantity, unitPriceKop });
  batch(fan, 2, 8500, "2026-12-01");
  batch(fan, 11, 9500, "2026-12-05");
  batch(controller, 5, 20000, "2026-12-02");
  batch(psu, 2, 30000, "2026-12-03");
  batch(adapter, 3, 1000, "2026-12-04");
  batch(radiator, 2, 1000, "2026-12-06");
  batch(radiator, 1, 1500, "2026-12-07");
  batch(radiator, 5, 2000, "2026-12-08");

  catalog.createPreset({
    name: "3 кулери і БЖ",
    items: [{ componentId: fan, quantity: 3 }, { componentId: controller, quantity: 1 }, { componentId: psu, quantity: 1 }],
  });

  const create = (componentId: string, quantity: number, saleAmount: string) =>
    orders.createOrder({ sourceId: source, items: [{ componentId, quantity }], printWeight: "0", saleAmount }).orderId;
  const paid = create(fan, 2, "1000");
  status.setPayment(paid, true);
  const unpaid = create(fan, 1, "500");
  // AC-23: one customer, two orders, the same tracking number.
  orders.updateOrder(paid, { trackingNumber: "2045-DUP", customerName: "Тест Клієнт" });
  orders.updateOrder(unpaid, { trackingNumber: "2045-DUP", customerName: "Тест Клієнт" });
  const cancelled = create(controller, 1, "777");
  cancel.cancelOrder(cancelled);
  cancel.setLoss(cancelled, "150");
  create(radiator, 2, "0"); // order №4 takes both pieces of the oldest radiator batch: exhausted
  // Order №5 is an imported one (AC-51, AC-52): amounts as transferred, no kit, 0,00 ₴ so the totals do not move.
  runInTransaction(db, (uow) =>
    orders.importOrders(uow, [
      {
        orderNumber: 5,
        title: "Імпортований комплект",
        sourceName: "ОЛХ",
        customerName: "Імпорт Клієнт",
        trackingNumber: null,
        paymentStatus: "unpaid",
        deliveryStatus: "not_shipped",
        saleKop: 0,
        costKop: 0,
        taxCoeffHundredths: 93,
        netProfitKop: 0,
        payoutKop: 0,
      },
    ]),
  );
}
