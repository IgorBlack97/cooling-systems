import { listBatches } from "@/modules/inventory";
import { newOrderValues, OrderForm, partOptions } from "@/modules/orders";
import { getSettings } from "@/modules/settings";

// Reads the database on every request; the build runs without one.
export const dynamic = "force-dynamic";

export default async function NewOrderPage() {
  const [settings, batches] = await Promise.all([getSettings(), listBatches()]);

  return (
    <main className="p-8">
      <OrderForm initial={newOrderValues(settings)} options={partOptions(batches, [])} />
    </main>
  );
}
