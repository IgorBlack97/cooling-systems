import { getDb } from "../../../shared/db/instance";
import { createOrdersReadService, type OrdersReadService } from "./read";
import { createSettingsService, type SettingsService } from "./settings";
import { createOrderSourcesService, type OrderSourcesService } from "./sources";

export type { OrderDetails, OrdersReadService, OrderSummary } from "./read";
export type { Settings, SettingsService } from "./settings";
export type { OrderSourcesService } from "./sources";

/** The public surface of the orders module, bound to the process database. */
export function orders(): OrdersReadService & SettingsService & OrderSourcesService {
  const db = getDb();
  return { ...createOrdersReadService({ db }), ...createSettingsService({ db }), ...createOrderSourcesService({ db }) };
}
