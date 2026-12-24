import { formatDate } from "../../_lib/format";
import { Alert } from "./alert";
import { Button } from "./button";
import { Money } from "./money";

export type PickerBatch = { id: string; purchaseDate: string; storeName: string; remaining: number; unitPriceKop: number };
export type PickerLine = { batchId: string; quantity: number; unitPriceKop: number };

export type BatchPickerProps = {
  componentName: string;
  quantity: number;
  /** Batches of this component in FIFO order; exhausted ones are dropped here too (AC-12). */
  batches: PickerBatch[];
  /** What the server would take: the FIFO proposal, or the manual picks as far as they go. */
  lines: PickerLine[];
  manual: boolean;
  /** Pieces typed per batch in manual mode. */
  picks: Record<string, number>;
  /** How many pieces the manual picks leave uncovered. */
  missing: number;
  topUp: PickerLine[];
  /** The component cannot be covered at all (AC-10). */
  error?: string;
  onManual: () => void;
  onAuto: () => void;
  onPick: (batchId: string, quantity: number) => void;
};

/**
 * Batches of one kit component: the FIFO proposal with the split between batches, a manual choice of other
 * batches (AC-11), a hint of how many to add and from where when a chosen batch is too small (AC-12).
 * It only displays and reports changes; the server prices and checks everything.
 */
export function BatchPicker({ componentName, batches, lines, manual, picks, missing, topUp, error, onManual, onAuto, onPick }: BatchPickerProps) {
  const open = batches.filter((b) => b.remaining > 0);
  const byId = new Map(open.map((b) => [b.id, b]));
  const label = (batchId: string) => {
    const batch = byId.get(batchId);
    return batch ? `${formatDate(batch.purchaseDate)}${batch.storeName ? `, ${batch.storeName}` : ""}` : "—";
  };

  if (open.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-line px-3 py-2 text-sm text-muted">
        Немає на складі: для «{componentName}» немає партій із залишком.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2 text-sm">
      {error ? <Alert variant="error">{error}</Alert> : null}

      {!manual && lines.length > 0 ? (
        <ul className="flex flex-col gap-1 text-muted">
          {lines.map((line) => (
            <li key={line.batchId}>
              Партія {label(line.batchId)} <span className="whitespace-nowrap">× {line.quantity}</span> · <Money kop={line.unitPriceKop} />
            </li>
          ))}
        </ul>
      ) : null}

      {manual ? (
        <ul className="flex flex-col gap-2">
          {open.map((batch) => (
            <li key={batch.id} className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                Партія {label(batch.id)} · <Money kop={batch.unitPriceKop} /> · залишок {batch.remaining}
              </span>
              <input
                type="text"
                inputMode="numeric"
                aria-label={`${componentName}: партія ${formatDate(batch.purchaseDate)}, взяти`}
                value={picks[batch.id] ? String(picks[batch.id]) : ""}
                placeholder="0"
                onChange={(event) => onPick(batch.id, Number.parseInt(event.target.value.replace(/\D/g, ""), 10) || 0)}
                className="min-h-11 w-20 rounded-md border border-line bg-surface px-3 text-right text-base"
              />
            </li>
          ))}
        </ul>
      ) : null}

      {missing > 0 ? (
        <Alert variant="warning">
          Бракує {missing} шт.
          {topUp.length > 0 ? ` Добрати можна так: ${topUp.map((t) => `добрати ${t.quantity} з партії ${label(t.batchId)}`).join("; ")}.` : ""}
        </Alert>
      ) : null}

      <div>
        {manual ? (
          <Button variant="secondary" onClick={onAuto}>
            Повернути пропозицію FIFO
          </Button>
        ) : (
          <Button variant="secondary" onClick={onManual}>
            Обрати іншу партію
          </Button>
        )}
      </div>
    </div>
  );
}
