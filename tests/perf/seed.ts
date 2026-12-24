import type { Db } from "../../src/shared/db/client";
import { createCatalogService, createInventoryService } from "../../src/modules/inventory/app";
import { createOrderStatusService } from "../../src/modules/orders/app/change-status";
import { createOrderSourcesService } from "../../src/modules/orders/app/sources";
import { createSettingsService } from "../../src/modules/orders/app/settings";
import { createOrdersWriteService } from "../../src/modules/orders/app/write";
import { PERF_BATCHES, PERF_ORDERS } from "./db";

const COMPONENTS = 20;

/**
 * Synthetic volume for QG-4: 500 batches over 20 components and 2 000 system orders (every third one paid, every fifth one shipped).
 * Names are made up (`Perf-00`, `Клієнт-0001`); nothing here comes from real data.
 */
export function seedPerfData(db: Db, counts = { orders: PERF_ORDERS, batches: PERF_BATCHES }) {
  const catalog = createCatalogService({ db });
  const inventory = createInventoryService({ db });
  const orders = createOrdersWriteService({ db });
  const status = createOrderStatusService({ db });

  createSettingsService({ db }).saveSettings({ taxCoeff: "0.93", pricePerGram: "0.60" });
  const store = catalog.createStore({ name: "Perf Магазин" }).id;
  const source = createOrderSourcesService({ db }).createSource({ name: "Perf Джерело" }).id;
  const components = Array.from({ length: COMPONENTS }, (_, i) => catalog.createComponent({ name: `Perf-${String(i).padStart(2, "0")}`, lowStockThreshold: 5 }).id);

  // Enough stock for every order, plus a reserve for the orders the measurement itself creates.
  const perBatch = Math.ceil((counts.orders + 200) / counts.batches) * 2;
  for (let i = 0; i < counts.batches; i += 1) {
    const day = String((i % 28) + 1).padStart(2, "0");
    inventory.addBatch({ componentId: components[i % COMPONENTS], storeId: store, purchaseDate: `2026-11-${day}`, quantity: perBatch, unitPriceKop: 5000 + (i % 50) * 100 });
  }

  for (let i = 0; i < counts.orders; i += 1) {
    const { orderId } = orders.createOrder({
      sourceId: source,
      items: [{ componentId: components[i % COMPONENTS], quantity: 1 }],
      printWeight: "0",
      saleAmount: String(300 + (i % 40) * 10),
      customerName: `Клієнт-${String(i).padStart(4, "0")}`,
    });
    if (i % 3 === 0) status.setPayment(orderId, true);
    if (i % 5 === 0) status.setDelivery(orderId, "shipped");
  }
}
