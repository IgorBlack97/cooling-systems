"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Alert } from "../../_components/ui/alert";
import { Button } from "../../_components/ui/button";
import { NumberField } from "../../_components/ui/number-field";
import { type SelectOption, SelectField } from "../../_components/ui/select-field";
import { TextField } from "../../_components/ui/text-field";
import type { Kind } from "./kinds";

export type PresetRow = { componentId: string; quantity: string };
export type RecordFormValues = { name: string; threshold: string; items: PresetRow[] };
export type RecordFormState = {
  fieldErrors?: { name?: string; threshold?: string; items?: string };
  alert?: string;
  /** What was typed, so a refused save does not wipe the form. */
  values?: RecordFormValues;
};

export type RecordFormProps = {
  kind: Kind;
  mode: "create" | "edit";
  recordId?: string;
  /** Active components to choose from in a preset. */
  components: SelectOption[];
  defaults: RecordFormValues;
  action: (previous: RecordFormState, formData: FormData) => Promise<RecordFormState>;
};

/** SCR-11: a name for every record; a component also has its threshold, a preset its kit. */
export function RecordForm({ kind, mode, components, defaults, action }: RecordFormProps) {
  const [state, formAction, pending] = useActionState<RecordFormState, FormData>(action, {});
  const initial = state.values ?? defaults;
  const [rows, setRows] = useState<PresetRow[]>(initial.items);
  const errors = state.fieldErrors ?? {};
  const setRow = (index: number, changes: Partial<PresetRow>) => setRows(rows.map((r, i) => (i === index ? { ...r, ...changes } : r)));

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.alert ? <Alert variant="error">{state.alert}</Alert> : null}
      <TextField name="name" label="Назва" defaultValue={initial.name} error={errors.name} />

      {kind === "components" ? (
        <NumberField
          name="threshold"
          label="Поріг «закінчується»"
          defaultValue={initial.threshold}
          error={errors.threshold}
          hint="Ціле число не менше нуля; порожньо — без порога"
        />
      ) : null}

      {kind === "presets" ? (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-medium">Склад пресета</legend>
          {errors.items ? <Alert variant="error">{errors.items}</Alert> : null}
          {rows.map((row, index) => (
            <div key={index} className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <SelectField
                  name={`component-${index}`}
                  label={`Компонент, рядок ${index + 1}`}
                  placeholder="Оберіть компонент"
                  options={components}
                  value={row.componentId}
                  onChange={(event) => setRow(index, { componentId: event.target.value })}
                />
              </div>
              <div className="w-24">
                <NumberField
                  name={`quantity-${index}`}
                  label="Кількість"
                  aria-label={`Кількість, рядок ${index + 1}`}
                  value={row.quantity}
                  onChange={(event) => setRow(index, { quantity: event.target.value })}
                />
              </div>
              <Button variant="secondary" onClick={() => setRows(rows.filter((_, i) => i !== index))}>
                Прибрати
              </Button>
            </div>
          ))}
          <div>
            <Button variant="secondary" onClick={() => setRows([...rows, { componentId: "", quantity: "1" }])}>
              Додати рядок
            </Button>
          </div>
          <input type="hidden" name="items" value={JSON.stringify(rows)} />
        </fieldset>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" pending={pending}>
          Зберегти
        </Button>
        {mode === "edit" ? (
          <Link href={`/catalogs?tab=${kind}`} className="inline-flex min-h-11 items-center justify-center rounded-md border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-canvas">
            Не зберігати
          </Link>
        ) : null}
      </div>
    </form>
  );
}
