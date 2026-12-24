import { dashboard } from "../../modules/dashboard/app";
import { DashboardView } from "../_components/dashboard-view";
import { requireSession } from "../_lib/session";

/** SCR-02. The layout does not re-run on client navigation, so the page checks the session itself. */
export default async function HomePage() {
  await requireSession();
  return <DashboardView data={dashboard().getDashboard()} />;
}
