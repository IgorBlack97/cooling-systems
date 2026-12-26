import { CardWarnings, getCardWarnings } from "@/modules/notifications";
import { countTones, getDebt, listOrders, OrdersView, parseListFilters } from "@/modules/orders";

// Reads the database on every request; the build runs without one.
export const dynamic = "force-dynamic";

const shortDate = new Intl.DateTimeFormat("uk-UA", { day: "2-digit", month: "2-digit" });

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseListFilters(await searchParams);
  const [orders, debt, toneCounts, cardWarnings] = await Promise.all([
    listOrders(filters),
    getDebt(),
    countTones(),
    getCardWarnings(),
  ]);

  return (
    <main className="flex flex-col gap-4 p-4 md:p-8">
      <h1 className="text-2xl font-semibold">Замовлення</h1>
      <CardWarnings warnings={cardWarnings} />
      <OrdersView
        orders={orders.map((order) => ({ ...order, date: shortDate.format(order.createdAt) }))}
        debt={debt}
        toneCounts={toneCounts}
        filters={filters}
      />
    </main>
  );
}
