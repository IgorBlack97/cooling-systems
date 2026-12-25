import { newOrderValues, OrderForm } from "@/modules/orders";
import { getSettings } from "@/modules/settings";

// Reads the database on every request; the build runs without one.
export const dynamic = "force-dynamic";

export default async function NewOrderPage() {
  return (
    <main className="p-8">
      <OrderForm initial={newOrderValues(await getSettings())} />
    </main>
  );
}
