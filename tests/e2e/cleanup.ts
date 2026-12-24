import { createCancelOrderService } from "../../src/modules/orders/app/cancel-order";
import { createOrdersReadService } from "../../src/modules/orders/app/read";
import { createDb } from "../../src/shared/db/client";
import { E2E_DB_URL } from "./db";
import { SEED_ORDER_COUNT } from "./seed";

/**
 * Orders made by a test are cancelled again, which gives their stock back, so every spec sees the seed data.
 * It goes straight to the database file the server uses (WAL, so both can work on it).
 */
export function cancelOrdersMadeByTests(): number {
  const db = createDb(E2E_DB_URL);
  try {
    const read = createOrdersReadService({ db });
    const cancel = createCancelOrderService({ db });
    const made = read.listOrders().filter((o) => o.orderNumber > SEED_ORDER_COUNT && !o.cancelled && o.origin === "system");
    for (const order of made) cancel.cancelOrder(order.id);
    return made.length;
  } finally {
    db.$client.close();
  }
}
