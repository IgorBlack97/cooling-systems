import { getDb } from "../../../shared/db/instance";
import { createPayoutsService, type PayoutsService } from "./service";

export type { OrderFact, PayoutsOverview, PayoutsService, PayoutView } from "./service";

/** The public surface of the payouts module, bound to the process database. */
export function payouts(): PayoutsService {
  return createPayoutsService({ db: getDb() });
}
