import { notFound } from "next/navigation";
import { getOrderParts, listBatches } from "@/modules/inventory";
import { getOrder, listEvents, OrderForm, OrderHistory, orderValues, partOptions } from "@/modules/orders";

// Reads the database on every request; the build runs without one.
export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = /^\d{1,15}$/.test(id) ? await getOrder(Number(id)) : null;
  if (!order) notFound();

  // Only the order's own saved values: the settings are never read here.
  const [parts, batches, events] = await Promise.all([
    getOrderParts(order.id),
    listBatches(),
    listEvents(order.id),
  ]);

  return (
    <main className="p-4 md:p-8">
      <OrderForm
        order={order}
        initial={orderValues(order, parts)}
        options={partOptions(batches, parts)}
        history={<OrderHistory events={events} />}
      />
    </main>
  );
}
