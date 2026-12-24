import type { Db } from "../../src/shared/db/client";
import { createCatalogService, createInventoryService } from "../../src/modules/inventory/app";
import { createCancelOrderService } from "../../src/modules/orders/app/cancel-order";
import { createOrderStatusService } from "../../src/modules/orders/app/change-status";
import { createOrderSourcesService } from "../../src/modules/orders/app/sources";
import { createOrdersWriteService } from "../../src/modules/orders/app/write";

const now = () => new Date("2026-12-24T12:00:00.000Z");

/**
 * The data of AC-34/35/36/66 for the dashboard:
 * fans 13 bought, 3 sold → 10 left; controllers 5; power supplies 2 (threshold 3); adapters exactly 3 (threshold 3).
 * Orders: №1 paid 1 000,00 ₴, №2 unpaid 500,00 ₴ (same tracking number), №3 cancelled. Purchased 2 845,00 ₴; sold 1 500,00 ₴ of which 1 000,00 ₴ paid; a cancelled order of 777,00 ₴ with a loss of 150,00 ₴.
 */
export function seedDashboardData(db: Db) {
  const catalog = createCatalogService({ db, now });
  const inventory = createInventoryService({ db, now });
  const orders = createOrdersWriteService({ db, now });
  const status = createOrderStatusService({ db, now });
  const cancel = createCancelOrderService({ db, now });

  const store = catalog.createStore({ name: "Prom" }).id;
  const source = createOrderSourcesService({ db, now }).createSource({ name: "ОЛХ" }).id;
  const fan = catalog.createComponent({ name: "Кулер" }).id;
  const controller = catalog.createComponent({ name: "Контролер" }).id;
  const psu = catalog.createComponent({ name: "Блок живлення", lowStockThreshold: 3 }).id;
  const adapter = catalog.createComponent({ name: "Перехідник", lowStockThreshold: 3 }).id;

  const batch = (componentId: string, quantity: number, unitPriceKop: number, purchaseDate: string) =>
    inventory.addBatch({ componentId, storeId: store, purchaseDate, quantity, unitPriceKop });
  batch(fan, 2, 8500, "2026-12-01");
  batch(fan, 11, 9500, "2026-12-05");
  batch(controller, 5, 20000, "2026-12-02");
  batch(psu, 2, 30000, "2026-12-03");
  batch(adapter, 3, 1000, "2026-12-04");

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
}
