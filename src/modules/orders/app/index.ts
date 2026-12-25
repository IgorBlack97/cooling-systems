import { getDb } from "../../../shared/db/instance";
import { createOrdersReadService, type OrdersReadService } from "./read";
import { createSettingsService, type SettingsService } from "./settings";
import { createCancelOrderService, type CancelOrderService } from "./cancel-order";
import { createOrderStatusService, type OrderStatusService } from "./change-status";
import { createOrderSourcesService, type OrderSourcesService } from "./sources";
import { createOrdersWriteService, type OrdersWriteService } from "./write";

export type { OrderDetails, OrdersReadService, OrderSummary } from "./read";
export type { Settings, SettingsService } from "./settings";
export type { ImportOrderRow } from "./import-orders";
export { importedOrderMoney } from "./import-orders";
export type { OrderSourcesService } from "./sources";
export type { OrderStatusService } from "./change-status";
export type { CancelOrderService } from "./cancel-order";
export type { OrderMoney } from "../domain/money";
export type { OrderInput, OrderItemInput, OrderPatch, OrderPreview, OrdersWriteService, PreviewItem } from "./write";

/** The public surface of the orders module, bound to the process database. */
export function orders(): OrdersReadService & SettingsService & OrderSourcesService & OrdersWriteService & OrderStatusService & CancelOrderService {
  const db = getDb();
  return {
    ...createOrdersReadService({ db }),
    ...createSettingsService({ db }),
    ...createOrderSourcesService({ db }),
    ...createOrdersWriteService({ db }),
    ...createOrderStatusService({ db }),
    ...createCancelOrderService({ db }),
  };
}
