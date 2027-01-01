import { Plus } from "lucide-react";
import Link from "next/link";
import { CardWarnings, getCardWarnings } from "@/modules/notifications";
import { countTones, getDebt, listOrders, OrdersView, parseListFilters } from "@/modules/orders";
import { buttonVariants } from "@/shared/ui/button";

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
    <main className="flex flex-col gap-4 p-4 max-md:pb-16 md:px-8 md:pt-4 md:pb-8">
      {/* A new order is always one click away: the header stays on a wide screen, the button floats on a narrow one. */}
      <div className="flex items-center justify-between gap-3 md:sticky md:top-0 md:z-20 md:-mx-8 md:bg-background md:px-8 md:py-3">
        <h1 className="text-2xl font-semibold">Замовлення</h1>
        <Link
          href="/orders/new"
          className={buttonVariants({
            className:
              "max-md:fixed max-md:right-4 max-md:bottom-[calc(5rem+env(safe-area-inset-bottom))] max-md:z-30 max-md:h-12 max-md:rounded-full max-md:px-4 max-md:shadow-lg",
          })}
        >
          <Plus aria-hidden />
          Нове замовлення
        </Link>
      </div>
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
