import Link from "next/link";
import type { Dashboard } from "../../modules/dashboard/app";
import { Card } from "./ui/card";
import { DataList } from "./ui/data-list";
import { EmptyState } from "./ui/empty-state";
import { Money } from "./ui/money";
import { StatCard } from "./ui/stat-card";

const LINK = "inline-flex min-h-11 items-center text-sm font-medium text-brand-700 hover:underline";

/**
 * SCR-02 as a pure view of the read model: one column at 360 px; from 1 280 px the stat cards sit in a row
 * and the lists in two columns. The loss of a cancelled order is not part of the data and is never shown (AC-37).
 */
export function DashboardView({ data }: { data: Dashboard }) {
  if (data.stock.length === 0 && data.kits.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-semibold">Панель керування</h1>
        <EmptyState
          title="Склад порожній, додайте перший компонент"
          hint="Щойно з'являться компоненти й партії, тут буде видно залишки, комплекти та суми."
          action={
            <Link href="/catalogs" className={LINK}>
              Додати компонент
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Панель керування</h1>

      <section aria-label="Суми" className="grid gap-3 xl:grid-cols-2">
        <StatCard label="Закуплено" value={<Money kop={data.purchasedKop} />} hint="усі партії, нові й перенесені" />
        <StatCard label="Продано" value={<Money kop={data.soldKop} />} hint="без скасованих" />
        <p className="text-sm text-muted xl:col-start-2">
          з них оплачено <Money kop={data.paidKop} />
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Комплекти за пресетами">
          <DataList
            rows={data.kits}
            rowKey={(k) => k.presetId}
            empty={{ title: "Пресетів ще немає", hint: "Створіть пресет у довідниках, щоб бачити, скільки комплектів можна зібрати." }}
            columns={[
              { key: "name", header: "Пресет", primary: true, render: (k) => k.name },
              { key: "kits", header: "Комплектів", render: (k) => <span className="font-semibold">{k.kits}</span> },
              { key: "limit", header: "Що обмежує", render: (k) => k.limitingComponent?.name ?? "—" },
            ]}
          />
        </Card>

        <Card title="Закінчується">
          {data.lowStock.length === 0 ? (
            <EmptyState title="Нічого не закінчується" />
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {data.lowStock.map((item) => (
                <li key={item.componentId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="min-w-0 break-words font-medium">{item.name}</span>
                  <span className="text-sm text-warning-700">
                    {item.remaining} / поріг {item.threshold}
                  </span>
                  <Link href={`/catalogs/components/${item.componentId}`} className={LINK}>
                    Задати поріг
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Залишки" className="xl:col-span-2">
          <DataList
            rows={data.stock}
            rowKey={(c) => c.componentId}
            empty={{ title: "Компонентів ще немає" }}
            columns={[
              { key: "name", header: "Компонент", primary: true, render: (c) => c.name },
              { key: "remaining", header: "Залишок", render: (c) => <span className="font-semibold">{c.remaining}</span> },
            ]}
          />
        </Card>
      </div>
    </div>
  );
}
