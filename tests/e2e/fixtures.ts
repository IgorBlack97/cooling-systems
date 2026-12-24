import { createCatalogService } from "../../src/modules/inventory/app";
import { createOrdersReadService } from "../../src/modules/orders/app/read";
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
  /** Default: one «Контролер» (200,00 ₴) for 500,00 ₴. */
  component?: string;
  quantity?: number;
  saleAmount?: string;
  /** Name of an order source; default: the first one. */
  source?: string;
};

/**
 * A system order (by default 500,00 ₴ for one controller: cost 200,00 ₴, payout 165,00 ₴) in the state a test needs, made through
 * the services on the e2e database. The test's cleanup cancels it again, which gives the controller back.
 */
export function makeOrder(fixture: OrderFixture = {}): string {
  const db = createDb(E2E_DB_URL);
  try {
    const sources = createOrderSourcesService({ db }).listSources();
    const source = (fixture.source ? sources.find((x) => x.name === fixture.source)! : sources[0]).id;
    const component = createCatalogService({ db }).listComponents().find((c) => c.name === (fixture.component ?? "Контролер"))!.id;
    const orders = createOrdersWriteService({ db });
    const status = createOrderStatusService({ db });
    const { orderId } = orders.createOrder({ sourceId: source, items: [{ componentId: component, quantity: fixture.quantity ?? 1 }], printWeight: "0", saleAmount: fixture.saleAmount ?? "500" });
    if (fixture.delivery) status.setDelivery(orderId, "shipped");
    if (fixture.payment) status.setPayment(orderId, true);
    if (fixture.delivery === "received") status.setDelivery(orderId, "received");
    if (fixture.given) createPayoutsService({ db }).markGiven({ orderId, payoutKop: createOrdersReadService({ db }).getOrder(orderId).payoutKop, paid: true, cancelled: false });
    if (fixture.cancelled) createCancelOrderService({ db }).cancelOrder(orderId);
    return orderId;
  } finally {
    db.$client.close();
  }
}

/** The number the order shows on screen (`#107`). */
export function orderNumberOf(orderId: string): number {
  const db = createDb(E2E_DB_URL);
  try {
    return createOrdersReadService({ db }).getOrder(orderId).orderNumber;
  } finally {
    db.$client.close();
  }
}
