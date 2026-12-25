import type { ReactNode } from "react";
import { formatDate, formatWeightDg } from "../_lib/format";
import { Alert } from "./ui/alert";
import { Card } from "./ui/card";
import { Money } from "./ui/money";
import { StatusBadge } from "./ui/status-badge";

export type OrderCardData = {
  orderNumber: number;
  origin: string;
  cancelled: boolean;
  customerName: string | null;
  /** The name from the old spreadsheet, shown for transferred orders. */
  title?: string | null;
  trackingNumber: string | null;
  sourceName: string;
  paymentStatus: string;
  deliveryStatus: string;
  saleAmountKop: number;
  printWeightDg: number;
  printCostKop: number;
  costKop: number;
  netProfitKop: number;
  payoutKop: number;
  lossKop: number | null;
  items: { name: string; quantity: number }[];
  /** What the order took from stock (released lines are not listed). */
  batches: { componentName: string; purchaseDate: string; quantity: number; unitPriceKop: number }[];
};

const DASH = "—";

function Row({ label, children, strong = false }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${strong ? "font-semibold" : ""}`}>
      <dt className="text-muted">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

/** SCR-07, the reading part: numbers as the server stored them (nothing is calculated here). The controls come as `controls`. */
export function OrderCardView({ order, controls }: { order: OrderCardData; controls: ReactNode }) {
  const imported = order.origin === "imported";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">#{order.orderNumber}</h1>
        {order.cancelled ? <StatusBadge status="cancelled" /> : null}
      </div>

      {imported ? (
        <Alert variant="info">
          Перенесене замовлення: суми показані як перенесено, без складу, партій і перерахунку. Статуси можна змінювати; склад і скасування недоступні, бо
          компоненти не прив&apos;язані до партій системи.
        </Alert>
      ) : null}

      <Card title="Статуси">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted">Оплата</span>
          <StatusBadge status={order.paymentStatus as never} />
          <span className="ml-2 text-sm text-muted">Доставка</span>
          <StatusBadge status={order.deliveryStatus as never} />
        </div>
        {controls}
      </Card>

      {!imported ? (
        <Card title="Склад комплекту">
          <ul className="flex flex-col gap-1 text-sm">
            {order.items.map((item) => (
              <li key={item.name}>
                {item.name} × {item.quantity}
              </li>
            ))}
          </ul>
          {order.cancelled ? (
            <p className="mt-2 text-sm text-muted">Компоненти повернено на склад у ті самі партії.</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-1 text-sm text-muted">
              {order.batches.map((b, i) => (
                <li key={`${b.componentName}-${b.purchaseDate}-${i}`}>
                  {b.componentName}: партія {formatDate(b.purchaseDate)} × {b.quantity} · <Money kop={b.unitPriceKop} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      <Card title="Гроші">
        <dl className="flex flex-col gap-2 text-sm">
          {!imported ? <Row label="Вага друку">{formatWeightDg(order.printWeightDg)}</Row> : null}
          {!imported ? (
            <Row label="Друк">
              <Money kop={order.printCostKop} />
            </Row>
          ) : null}
          <Row label="Сума продажу">
            <Money kop={order.saleAmountKop} />
          </Row>
          <Row label="Собівартість">
            <Money kop={order.costKop} />
          </Row>
          <Row label="Чистий прибуток" strong>
            <Money kop={order.netProfitKop} />
          </Row>
          <Row label="Виплата" strong>
            <Money kop={order.payoutKop} />
          </Row>
          {order.cancelled && order.lossKop !== null ? (
            <Row label="Збиток">
              <Money kop={order.lossKop} />
            </Row>
          ) : null}
        </dl>
      </Card>

      <Card title="Деталі">
        <dl className="flex flex-col gap-2 text-sm">
          {order.title ? <Row label="Назва">{order.title}</Row> : null}
          <Row label="Клієнт">{order.customerName ?? DASH}</Row>
          <Row label="ТТН">{order.trackingNumber ?? DASH}</Row>
          <Row label="Джерело">{order.sourceName}</Row>
        </dl>
      </Card>
    </div>
  );
}
