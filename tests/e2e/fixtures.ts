import { createCatalogService } from "../../src/modules/inventory/app";
import { createOrderStatusService } from "../../src/modules/orders/app/change-status";
import { createCancelOrderService } from "../../src/modules/orders/app/cancel-order";
import { createOrderSourcesService } from "../../src/modules/orders/app/sources";
import { createOrdersWriteService } from "../../src/modules/orders/app/write";
import { createPayoutsService } from "../../src/modules/payouts/app";
import { createDb } from "../../src/shared/db/client";
import { E2E_DB_URL } from "./db";

export type OrderFixture = {
  payment?: "paid";
  delivery?: "shipped" | "received";
  /** The payout was handed to the father (needs `payment: "paid"`). */
  given?: boolean;
  cancelled?: boolean;
};

/**
 * A system order for 500,00 ₴ of one controller (cost 200,00 ₴, payout 165,00 ₴) in the state a test needs, made through the
 * services on the e2e database. The test's cleanup cancels it again, which gives the controller back.
 */
export function makeOrder(fixture: OrderFixture = {}): string {
  const db = createDb(E2E_DB_URL);
  try {
    const source = createOrderSourcesService({ db }).listSources()[0].id;
    const controller = createCatalogService({ db }).listComponents().find((c) => c.name === "Контролер")!.id;
    const orders = createOrdersWriteService({ db });
    const status = createOrderStatusService({ db });
    const { orderId } = orders.createOrder({ sourceId: source, items: [{ componentId: controller, quantity: 1 }], printWeight: "0", saleAmount: "500" });
    if (fixture.delivery) status.setDelivery(orderId, "shipped");
    if (fixture.payment) status.setPayment(orderId, true);
    if (fixture.delivery === "received") status.setDelivery(orderId, "received");
    if (fixture.given) createPayoutsService({ db }).markGiven({ orderId, payoutKop: 16500, paid: true, cancelled: false });
    if (fixture.cancelled) createCancelOrderService({ db }).cancelOrder(orderId);
    return orderId;
  } finally {
    db.$client.close();
  }
}
