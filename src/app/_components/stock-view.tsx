import Link from "next/link";
import type { StockOverview } from "../../modules/inventory/app";
import { formatDate } from "../_lib/format";
import { Card } from "./ui/card";
import { DataList } from "./ui/data-list";
import { EmptyState } from "./ui/empty-state";
import { Money } from "./ui/money";
import { StatCard } from "./ui/stat-card";
import { StatusBadge } from "./ui/status-badge";

const BUTTON_LINK =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700";

/** SCR-03: components with their remainder and batches in FIFO order (the order the read model gives), and the purchased total. */
export function StockView({ stock, storeNames }: { stock: StockOverview; storeNames: Record<string, string> }) {
  if (stock.components.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-semibold">Склад</h1>
        <EmptyState
          title="Компонентів ще немає"
          hint="Спершу додайте компонент і магазин у довідниках."
          action={
            <Link href="/catalogs" className={BUTTON_LINK}>
              До довідників
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Склад</h1>
        <Link href="/stock/batches/new" className={BUTTON_LINK}>
          Додати партію
        </Link>
      </div>

      <StatCard label="Закуплено" value={<Money kop={stock.totalPurchasedKop} />} hint="сума вкладень за всі партії" />

      {stock.components.map((component) => (
        <Card key={component.componentId} title={component.name}>
          <p className="mb-3 text-sm text-muted">
            Залишок: <span className="font-semibold text-ink">{component.remaining}</span> · закуплено <Money kop={component.purchasedKop} />
          </p>
          <DataList
            rows={component.batches}
            rowKey={(b) => b.id}
            rowHref={(b) => `/stock/batches/${b.id}`}
            empty={{ title: "Партій ще немає", hint: "Додайте першу партію цього компонента." }}
            columns={[
              { key: "date", header: "Дата закупівлі", primary: true, render: (b) => formatDate(b.purchaseDate) },
              { key: "store", header: "Магазин", render: (b) => (b.storeId ? (storeNames[b.storeId] ?? "—") : "—") },
              { key: "initial", header: "Початково", render: (b) => b.initialQuantity },
              {
                key: "remaining",
                header: "Залишок",
                render: (b) => (
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{b.remaining}</span>
                    {b.remaining === 0 ? <StatusBadge status="exhausted" /> : null}
                  </span>
                ),
              },
              { key: "price", header: "Ціна за шт", render: (b) => <Money kop={b.unitPriceKop} /> },
            ]}
          />
        </Card>
      ))}
    </div>
  );
}
