import { getDb } from "../../../shared/db/instance";
import { createDashboardService, type DashboardService } from "./get-dashboard";

export type { Dashboard, DashboardService } from "./get-dashboard";

/** The public surface of the dashboard module (read-only), bound to the process database. */
export function dashboard(): DashboardService {
  return createDashboardService({ db: getDb() });
}
