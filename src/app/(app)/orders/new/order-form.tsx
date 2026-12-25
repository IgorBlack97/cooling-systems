"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Alert } from "../../../_components/ui/alert";
import { BatchPicker, type PickerBatch, type PickerLine } from "../../../_components/ui/batch-picker";
import { Button } from "../../../_components/ui/button";
import { Card } from "../../../_components/ui/card";
import { Checkbox } from "../../../_components/ui/checkbox";
import { MoneyField } from "../../../_components/ui/money-field";
import { Money } from "../../../_components/ui/money";
import { NumberField } from "../../../_components/ui/number-field";
import { SelectField } from "../../../_components/ui/select-field";
import { TextField } from "../../../_components/ui/text-field";
import { kitFromPreset, type KitRow, type OrderFormState, resetPicks, toOrderInput } from "../../../_lib/order-form";
import type { FormResult } from "../../../_lib/order-errors";
import type { OrderMoney, PreviewItem } from "../../../../modules/orders/app";
import { createOrderAction, previewFieldsAction, previewOrderAction } from "../actions";

/** What the calculation card shows; `items` (batches per component) only comes with a full preview. */
type Calc = OrderMoney & { items?: PreviewItem[]; incomplete?: boolean };

export type OrderFormProps = {
  components: { id: string; name: string }[];
  presets: { id: string; name: string; items: { componentId: string; quantity: number }[] }[];
  sources: { id: string; name: string }[];
  /** Batches with stock per component, oldest first. */
  batches: Record<string, PickerBatch[]>;
  initialPresetId: string;
  /**
   * Editing an existing order (SCR-07) instead of creating one. `limited`: after shipping, or imported, only the
   * fields can change; the kit and the weight stay read-only (AC-22, AC-52).
   */
  edit?: {
    orderId: string;
    initial: OrderFormState;
    limited: boolean;
    /** An imported order: the sale amount and «Без податку» stay as transferred, so profit and payout do not move (AC-40, AC-51). */
    moneyLocked?: boolean;
    cancelHref: string;
    save: (state: OrderFormState) => Promise<FormResult | void>;
  };
};

const DEBOUNCE_MS = 250;

/** SCR-06: the kit, batches by FIFO, print weight, sale amount and a live calculation that the server does. */
export function OrderForm({ components, presets, sources, batches, initialPresetId, edit }: OrderFormProps) {
  const limited = edit?.limited === true;
  const moneyLocked = edit?.moneyLocked === true;
  const initialPreset = presets.find((p) => p.id === initialPresetId);
  const [state, setState] = useState<OrderFormState>(edit?.initial ?? {
    presetId: initialPreset?.id ?? "",
    kit: initialPreset ? kitFromPreset(initialPreset.items) : [],
    printWeight: "0",
    saleAmount: "",
    sourceId: "",
    customerName: "",
    trackingNumber: "",
    taxExempt: false,
  });
  const [answer, setPreview] = useState<Calc | null>(null);
  // A limited edit has no kit but still has money to calculate.
  const preview = state.kit.length > 0 || limited ? answer : null;
  const [result, setResult] = useState<FormResult>({});
  const [saving, startSaving] = useTransition();
  const latest = useRef(0);

  const nameOf = (id: string) => components.find((c) => c.id === id)?.name ?? "—";
  const patch = (changes: Partial<OrderFormState>) => setState((s) => ({ ...s, ...changes }));

  // The server does the arithmetic; the answer of an older request never overwrites a newer one.
  useEffect(() => {
    if (state.kit.length === 0 && !limited) {
      latest.current += 1; // an answer still in flight must not show up for an empty kit
      return;
    }
    const ticket = ++latest.current;
    const timer = setTimeout(async () => {
      const reply =
        limited && edit
          ? await previewFieldsAction(edit.orderId, { saleAmount: state.saleAmount.trim() === "" ? "0" : state.saleAmount, taxExempt: state.taxExempt })
          : await previewOrderAction(toOrderInput(state, { forPreview: true }), edit?.orderId);
      if (ticket !== latest.current) return;
      // An answer with an error (a half-typed amount, a bad weight) must not leave the numbers of the previous input.
      setPreview("preview" in reply ? reply.preview : null);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [state, limited, edit]);

  const setKit = (kit: KitRow[]) => patch({ kit });
  const updateRow = (componentId: string, changes: Partial<KitRow>) =>
    setKit(state.kit.map((row) => (row.componentId === componentId ? { ...row, ...changes } : row)));

  // A shortage or an error leaves cost, profit and payout meaningless: they are not shown instead of a wrong figure.
  const incomplete = preview?.incomplete === true;
  const shown = incomplete ? null : preview;
  const planOf = (componentId: string) => preview?.items?.find((i) => i.componentId === componentId);
  const addable = components.filter((c) => !state.kit.some((row) => row.componentId === c.id));

  function save() {
    setResult({});
    startSaving(async () => {
      setResult((await (edit ? edit.save(state) : createOrderAction(toOrderInput(state)))) ?? {});
    });
  }

  const errors = result.fieldErrors ?? {};
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      {result.alert ? <Alert variant="error">{result.alert}</Alert> : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <div className="flex flex-col gap-4">
          {limited && state.kit.length > 0 ? (
            <Card title="Склад комплекту">
              <ul className="flex flex-col gap-1 text-sm">
                {state.kit.map((row) => (
                  <li key={row.componentId}>
                    {nameOf(row.componentId)} × {row.quantity}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-muted">Вага друку: {state.printWeight} г</p>
              <div className="mt-3">
                <Alert variant="info">Після відправлення склад і вага друку не змінюються, а лишається скасування замовлення.</Alert>
              </div>
            </Card>
          ) : null}
          {!limited ? (
          <Card title="Склад комплекту">
            <div className="flex flex-col gap-4">
              {edit ? null : (
              <SelectField
                name="presetId"
                label="Пресет"
                placeholder="Без пресета"
                options={presets.map((p) => ({ value: p.id, label: p.name }))}
                value={state.presetId}
                onChange={(event) => {
                  const preset = presets.find((p) => p.id === event.target.value);
                  patch({ presetId: event.target.value, kit: preset ? kitFromPreset(preset.items) : state.kit });
                }}
              />
              )}

              {state.kit.length === 0 ? <p className="text-sm text-muted">Додайте до замовлення склад комплекту: оберіть пресет або додайте компонент.</p> : null}
              {errors.items ? <Alert variant="error">{errors.items}</Alert> : null}

              {state.kit.map((row) => {
                const plan = planOf(row.componentId);
                const lines: PickerLine[] = plan?.lines ?? [];
                return (
                  <div key={row.componentId} className="flex flex-col gap-2 rounded-md border border-line p-3">
                    <div className="flex items-end gap-3">
                      <div className="min-w-0 flex-1">
                        <NumberField
                          name={`quantity-${row.componentId}`}
                          label={nameOf(row.componentId)}
                          aria-label={`${nameOf(row.componentId)}: кількість`}
                          value={row.quantity}
                          onChange={(event) => setKit(resetPicks(state.kit, row.componentId).map((r) => (r.componentId === row.componentId ? { ...r, quantity: event.target.value } : r)))}
                        />
                      </div>
                      <Button variant="secondary" onClick={() => setKit(state.kit.filter((r) => r.componentId !== row.componentId))}>
                        Видалити зі складу
                      </Button>
                    </div>
                    <BatchPicker
                      componentName={nameOf(row.componentId)}
                      quantity={Number.parseInt(row.quantity, 10) || 0}
                      batches={batches[row.componentId] ?? []}
                      lines={lines}
                      manual={row.manual}
                      picks={row.picks}
                      missing={plan?.missing ?? 0}
                      topUp={plan?.topUp ?? []}
                      error={plan?.error?.message}
                      onManual={() => updateRow(row.componentId, { manual: true, picks: Object.fromEntries(lines.map((l) => [l.batchId, l.quantity])) })}
                      onAuto={() => updateRow(row.componentId, { manual: false, picks: {} })}
                      onPick={(batchId, quantity) => updateRow(row.componentId, { picks: { ...row.picks, [batchId]: quantity } })}
                    />
                  </div>
                );
              })}

              {addable.length > 0 ? (
                <SelectField
                  name="addComponent"
                  label="Додати компонент"
                  placeholder="Оберіть компонент"
                  options={addable.map((c) => ({ value: c.id, label: c.name }))}
                  value=""
                  onChange={(event) => event.target.value && setKit([...state.kit, { componentId: event.target.value, quantity: "1", manual: false, picks: {} }])}
                />
              ) : null}
            </div>
          </Card>
          ) : null}

          <Card title="Продаж">
            <div className="flex flex-col gap-4">
              {limited ? null : (
                <NumberField name="printWeight" label="Вага друку, г" step="0.1" value={state.printWeight} error={errors.printWeight} onChange={(e) => patch({ printWeight: e.target.value })} />
              )}
              {moneyLocked ? (
                <Alert variant="info">Перенесене замовлення: прибуток і виплата збережені як перенесено, тому суму продажу й «Без податку» змінити не можна.</Alert>
              ) : null}
              <MoneyField
                name="saleAmount"
                label="Сума продажу"
                value={state.saleAmount}
                error={errors.saleAmount}
                readOnly={moneyLocked}
                onChange={(e) => patch({ saleAmount: e.target.value })}
              />
              <SelectField
                name="sourceId"
                label="Джерело"
                placeholder="Оберіть джерело"
                options={sources.map((s) => ({ value: s.id, label: s.name }))}
                value={state.sourceId}
                error={errors.source}
                onChange={(e) => patch({ sourceId: e.target.value })}
              />
              <TextField name="customerName" label="Клієнт" value={state.customerName} onChange={(e) => patch({ customerName: e.target.value })} />
              <TextField name="trackingNumber" label="ТТН" value={state.trackingNumber} onChange={(e) => patch({ trackingNumber: e.target.value })} />
              <Checkbox name="taxExempt" label="Без податку" checked={state.taxExempt} disabled={moneyLocked} onChange={(e) => patch({ taxExempt: e.target.checked })} />
            </div>
          </Card>
        </div>

        <Card title="Розрахунок" className="xl:sticky xl:top-4">
          <dl className="flex flex-col gap-2 text-sm">
            <Row label="Друк" kop={preview?.printCostKop ?? 0} />
            <Row label="Собівартість" kop={shown?.costKop ?? 0} hidden={incomplete} />
            <Row label="Чистий прибуток" kop={shown?.netProfitKop ?? 0} strong hidden={incomplete} />
            <Row label="Виплата" kop={shown?.payoutKop ?? 0} strong hidden={incomplete} />
          </dl>
          {incomplete ? (
            <div className="mt-3">
              <Alert variant="warning">Розрахунок буде, коли склад покриє кількість: оберіть партії або додайте бракуюче.</Alert>
            </div>
          ) : null}
          {!incomplete && preview?.payoutBelowThreshold ? (
            <div className="mt-3">
              <Alert variant="warning">Чистий прибуток замовлення менший за 100 грн: виплата 0.</Alert>
            </div>
          ) : null}
        </Card>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" pending={saving}>
          Зберегти
        </Button>
        {edit ? (
          <Link href={edit.cancelHref} className="inline-flex min-h-11 items-center justify-center rounded-md border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-canvas">
            Не зберігати
          </Link>
        ) : null}
      </div>
    </form>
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
