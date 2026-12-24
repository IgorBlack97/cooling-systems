import { Card } from "../_components/ui/card";
import { requireSession } from "../_lib/session";

/** Placeholder behind the login until the dashboard (SCR-02) replaces it. */
export default async function HomePage() {
  // The layout does not re-run on client navigation, so every page checks the session itself.
  await requireSession();
  return (
    <Card title="Панель керування">
      <p className="text-sm text-muted">Дані буде показано тут.</p>
    </Card>
  );
}
