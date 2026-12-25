import { formatKop } from "../../_lib/format";
import { Alert } from "../../_components/ui/alert";
import { Card } from "../../_components/ui/card";
import { type Column, DataList } from "../../_components/ui/data-list";
import { EmptyState } from "../../_components/ui/empty-state";
import { Money } from "../../_components/ui/money";
import { StatCard } from "../../_components/ui/stat-card";
import { StatusBadge } from "../../_components/ui/status-badge";
import { PayoutAction } from "./payout-action";

export type PayoutLine = {
  orderId: string;
  orderNumber: number;
  customerName: string | null;
  /** What the order's payout is, whether or not it is due yet. */
  payoutKop: number;
  dueKop: number;
  givenKop: number;
  isGiven: boolean;
  /** Cash still to hand over, from the payouts domain (given is cash minus repaid debt, ADR-0006). */
  restKop: number;
  paid: boolean;
  cancelled: boolean;
  /** The payout is 0 only because the profit is under the 100 UAH deduction (AC-26). */
  payoutBelowThreshold: boolean;
};

export type PayoutsViewProps = {
  /** Σ due − Σ given when positive. */
  owedKop: number;
  /** The father owes the owner when the balance is negative (AC-32). */
  debtKop: number;
  pendingKop: number;
  /** Payouts of paid orders. */
  due: PayoutLine[];
  /** Payouts of unpaid orders: expected, outside the balance (AC-27). */
  pending: PayoutLine[];
  /** Given more than is due now (AC-32, AC-54, AC-57). */
  adjustments: PayoutLine[];
};

const DASH = "—";

const who = (line: PayoutLine) => line.customerName ?? DASH;

function adjustmentReason(line: PayoutLine): string {
  if (line.cancelled) return "скасовано";
  if (!line.paid) return "оплату знято";
  return "суму змінено";
}

const dueColumns: Column<PayoutLine>[] = [
  { key: "number", header: "№", primary: true, render: (l) => `#${l.orderNumber}` },
  { key: "customer", header: "Клієнт", render: who },
  {
    key: "payout",
    header: "Виплата",
    render: (l) => (
      <span className="flex flex-col gap-1">
        <Money kop={l.payoutKop} />
        {l.payoutKop === 0 && l.payoutBelowThreshold ? <span className="text-xs text-muted">прибуток замовлення менший за 100 грн: виплата 0</span> : null}
      </span>
    ),
  },
  {
    key: "status",
    header: "Статус",
    render: (l) => (
      <span className="flex flex-col gap-1">
        <StatusBadge status={l.isGiven ? "given" : "not_given"} />
        {l.isGiven && l.restKop > 0 ? (
          <span className="text-xs text-muted">
            ще належить <Money kop={l.restKop} />
          </span>
        ) : null}
        {!l.isGiven && l.givenKop > 0 ? (
          <span className="text-xs text-muted">
            вже віддано <Money kop={l.givenKop} />, лишилось <Money kop={l.restKop} />
          </span>
        ) : null}
      </span>
    ),
  },
  {
    key: "action",
    header: "",
    render: (l) => (l.payoutKop === 0 ? null : <PayoutAction orderId={l.orderId} isGiven={l.isGiven} restKop={l.isGiven ? l.restKop : 0} />),
  },
];

const pendingColumns: Column<PayoutLine>[] = [
  { key: "number", header: "№", primary: true, render: (l) => `#${l.orderNumber}` },
  { key: "customer", header: "Клієнт", render: who },
  { key: "payout", header: "Виплата", render: (l) => <Money kop={l.payoutKop} /> },
  { key: "status", header: "Статус", render: () => <span className="text-sm text-muted">чекає оплати</span> },
  { key: "action", header: "", render: (l) => <PayoutAction orderId={l.orderId} isGiven={false} /> },
];

const adjustmentColumns: Column<PayoutLine>[] = [
  { key: "number", header: "№", primary: true, render: (l) => `#${l.orderNumber}` },
  { key: "reason", header: "Чому", render: adjustmentReason },
  { key: "given", header: "Віддано", render: (l) => `віддано ${formatKop(l.givenKop)}` },
  { key: "diff", header: "Різниця", render: (l) => <Money kop={l.dueKop - l.givenKop} /> },
  {
    key: "action",
    header: "",
    render: (l) => (l.isGiven && l.paid && !l.cancelled ? <PayoutAction orderId={l.orderId} isGiven /> : null),
  },
];

/** SCR-08: the same for every account (AC-28); the payout buttons work for whoever is signed in. */
export function PayoutsView({ owedKop, debtKop, pendingKop, due, pending, adjustments }: PayoutsViewProps) {
  const nothing = due.length === 0 && pending.length === 0 && adjustments.length === 0 && debtKop === 0;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Виплати</h1>

      <StatCard label="Належить Батькові" value={<Money kop={owedKop} />} hint="виплати оплачених замовлень, що ще не віддано" />

      {debtKop > 0 ? (
        <Alert variant="info">
          <strong>
            Борг Батька: <Money kop={debtKop} />
          </strong>
          <br />
          Гаситься автоматично з нових виплат
        </Alert>
      ) : null}

      {nothing ? (
        <EmptyState title="Виплат ще немає" hint="Вони з'являться, щойно буде створено замовлення." />
      ) : (
        <>
          {due.length > 0 ? (
            <Card title="Виплати">
              <DataList rows={due} rowKey={(l) => l.orderId} columns={dueColumns} empty={{ title: "Виплат ще немає" }} />
            </Card>
          ) : null}

          {adjustments.length > 0 ? (
            <Card title="Коригування">
              <DataList rows={adjustments} rowKey={(l) => l.orderId} columns={adjustmentColumns} empty={{ title: "Коригувань немає" }} />
            </Card>
          ) : null}

          {pending.length > 0 ? (
            <Card title="Очікувані (замовлення не оплачені)">
              <p className="mb-3 text-sm text-muted">
                Разом <Money kop={pendingKop} />: у суму, що належить, не входять, доки замовлення не оплачене.
              </p>
              <DataList rows={pending} rowKey={(l) => l.orderId} columns={pendingColumns} empty={{ title: "Очікуваних немає" }} />
            </Card>
          ) : null}
        </>
      )}
    </div>
  );
}
