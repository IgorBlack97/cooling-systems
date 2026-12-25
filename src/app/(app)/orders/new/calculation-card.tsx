import type { OrderMoney } from "../../../../modules/orders/app";
import { Alert } from "../../../_components/ui/alert";
import { Card } from "../../../_components/ui/card";
import { Money } from "../../../_components/ui/money";

export type CalculationCardProps = {
  calc: OrderMoney | null;
  /** The message of a preview that failed: no figure is shown, only the reason (AC-75). */
  failure: string | null;
  /** The stock does not cover the kit: cost, profit and payout mean nothing yet (AC-10). */
  incomplete: boolean;
};

/** The «Розрахунок» card of the order form: the server's figures, or dashes with the reason when there are none. */
export function CalculationCard({ calc, failure, incomplete }: CalculationCardProps) {
  const unknown = incomplete || failure !== null;
  return (
    <Card title="Розрахунок" className="xl:sticky xl:top-4">
      <dl className="flex flex-col gap-2 text-sm">
        <Row label="Друк" kop={calc?.printCostKop ?? 0} hidden={failure !== null} />
        <Row label="Собівартість" kop={calc?.costKop ?? 0} hidden={unknown} />
        <Row label="Чистий прибуток" kop={calc?.netProfitKop ?? 0} strong hidden={unknown} />
        <Row label="Виплата" kop={calc?.payoutKop ?? 0} strong hidden={unknown} />
      </dl>
      {failure !== null ? (
        <div className="mt-3">
          <Alert variant="warning">Розрахунку немає: {failure}</Alert>
        </div>
      ) : null}
      {incomplete ? (
        <div className="mt-3">
          <Alert variant="warning">Розрахунок буде, коли склад покриє кількість: оберіть партії або додайте бракуюче.</Alert>
        </div>
      ) : null}
      {!unknown && calc?.payoutBelowThreshold ? (
        <div className="mt-3">
          <Alert variant="warning">Чистий прибуток замовлення менший за 100 грн: виплата 0.</Alert>
        </div>
      ) : null}
    </Card>
  );
}

function Row({ label, kop, strong = false, hidden = false }: { label: string; kop: number; strong?: boolean; hidden?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${strong ? "font-semibold" : ""}`}>
      <dt className="text-muted">{label}</dt>
      <dd>{hidden ? "—" : <Money kop={kop} />}</dd>
    </div>
  );
}
