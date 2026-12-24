import { createCatalogService } from "../../src/modules/inventory/app";
import { createOrderSourcesService } from "../../src/modules/orders/app/sources";
import { createPayoutsService } from "../../src/modules/payouts/app";
import { createCancelOrderService } from "../../src/modules/orders/app/cancel-order";
import { createOrdersReadService } from "../../src/modules/orders/app/read";
import { createDb } from "../../src/shared/db/client";
import { E2E_DB_URL } from "./db";
import { SEED_ORDER_COUNT } from "./seed";

/**
 * Orders made by a test are cancelled again, which gives their stock back, so every spec sees the seed data.
 * A payout that a test handed to the father is taken back first: a given amount of a cancelled order would stay
 * as a line of the balance, and the next test could no longer give anything.
 * It goes straight to the database file the server uses (WAL, so both can work on it).
 */
export function cancelOrdersMadeByTests(): number {
  const db = createDb(E2E_DB_URL);
  try {
    const read = createOrdersReadService({ db });
    const cancel = createCancelOrderService({ db });
    const payouts = createPayoutsService({ db });
    const made = read.listOrders().filter((o) => o.orderNumber > SEED_ORDER_COUNT && o.origin === "system");
    for (const order of made) {
      payouts.unmarkGiven(order.id);
      if (!order.cancelled) cancel.cancelOrder(order.id);
    }
    return made.length;
  } finally {
    db.$client.close();
  }
}

const CATALOG_NAMES = {
  components: ["E2E Компонент"],
  presets: ["4 кулери й контролер"],
  stores: ["E2E Магазин"],
  sources: ["E2E Джерело", "E2E Джерело 2"],
};

/**
 * Records that the catalog specs created. A record that an order already uses cannot be deleted (that is the point of
 * AC-64); it stays archived and its name is free again, so the next run can create it anew.
 */
export function removeCatalogRecordsMadeByTests(): void {
  const db = createDb(E2E_DB_URL);
  try {
    const catalog = createCatalogService({ db });
    const sources = createOrderSourcesService({ db });
    const attempt = (remove: () => void) => {
      try {
        remove();
      } catch {
        /* used: stays archived */
      }
    };
    for (const row of catalog.listComponents({ includeArchived: true })) if (CATALOG_NAMES.components.includes(row.name)) attempt(() => catalog.deleteComponent(row.id));
    for (const row of catalog.listPresets({ includeArchived: true })) if (CATALOG_NAMES.presets.includes(row.name)) attempt(() => catalog.deletePreset(row.id));
    for (const row of catalog.listStores({ includeArchived: true })) if (CATALOG_NAMES.stores.includes(row.name)) attempt(() => catalog.deleteStore(row.id));
    for (const row of sources.listSources({ includeArchived: true })) if (CATALOG_NAMES.sources.includes(row.name)) attempt(() => sources.deleteSource(row.id));
  } finally {
    db.$client.close();
  }
}
