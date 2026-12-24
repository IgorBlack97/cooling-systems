import Link from "next/link";
import type { OrderSummary } from "../../modules/orders/app";
import { Button } from "./ui/button";
import { DataList } from "./ui/data-list";
import { Money } from "./ui/money";
import { StatusBadge, type BadgeStatus } from "./ui/status-badge";

const BUTTON_LINK =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700";
const DASH = "—";

/** SCR-05: imported and new orders alike, newest first; a cancelled order keeps its number and shows only the «скасовано» badge. */
export function OrdersListView({ orders, query }: { orders: OrderSummary[]; query: string }) {
  const searching = query.trim() !== "";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Замовлення</h1>
        <Link href="/orders/new" className={BUTTON_LINK}>
          Нове замовлення
        </Link>
      </div>

      <form method="get" className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium" htmlFor="field-tracking">
          ТТН
          <input
            id="field-tracking"
            name="tracking"
            type="search"
            defaultValue={query}
            className="min-h-11 w-full rounded-md border border-line bg-surface px-3 text-base font-normal"
          />
        </label>
        <Button type="submit" variant="secondary">
          Знайти
        </Button>
      </form>

      <DataList
        rows={orders}
        rowKey={(o) => o.id}
        rowHref={(o) => `/orders/${o.id}`}
        empty={
          searching
            ? { title: "За ТТН нічого не знайдено", hint: "Перевірте номер або очистіть пошук." }
            : {
                title: "Замовлень ще немає",
                hint: "Створіть перше замовлення зі складу.",
                action: (
                  <Link href="/orders/new" className={BUTTON_LINK}>
                    Нове замовлення
                  </Link>
                ),
              }
        }
        columns={[
          { key: "number", header: "№", primary: true, render: (o) => `#${o.orderNumber}` },
          { key: "customer", header: "Клієнт", render: (o) => o.customerName ?? DASH },
          { key: "tracking", header: "ТТН", render: (o) => o.trackingNumber ?? DASH },
          { key: "amount", header: "Сума", render: (o) => <Money kop={o.saleAmountKop} /> },
          {
            key: "status",
            header: "Статус",
            render: (o) =>
              o.cancelled ? (
                <StatusBadge status="cancelled" />
              ) : (
                <span className="inline-flex flex-wrap gap-1">
                  <StatusBadge status={o.paymentStatus as BadgeStatus} />
                  <StatusBadge status={o.deliveryStatus as BadgeStatus} />
                </span>
              ),
          },
        ]}
      />
    </div>
  );
}
