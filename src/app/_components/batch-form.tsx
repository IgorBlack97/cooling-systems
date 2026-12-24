"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";
import { MoneyField } from "./ui/money-field";
import { NumberField } from "./ui/number-field";
import { type SelectOption, SelectField } from "./ui/select-field";
import { TextField } from "./ui/text-field";

export type BatchFormField = "component" | "quantity" | "unitPrice" | "purchaseDate" | "store";
export type BatchFormState = {
  fieldErrors?: Partial<Record<BatchFormField, string>>;
  /** An error that is not about one field (e.g. the remainder would go negative). */
  alert?: string;
  /** What the person typed, so a failed save does not wipe the form. */
  values?: Partial<Record<"componentId" | "quantity" | "unitPrice" | "purchaseDate" | "storeId", string>>;
};

export type BatchFormProps = {
  mode: "create" | "edit";
  batchId?: string;
  /** Anything was ever written off: price, date and deletion are frozen (AC-58). */
  used?: boolean;
  components: SelectOption[];
  stores: SelectOption[];
  defaults: { componentId: string; quantity: string; unitPrice: string; purchaseDate: string; storeId: string };
  action: (previous: BatchFormState, formData: FormData) => Promise<BatchFormState>;
};

/** SCR-04: create and edit of a batch with validation, blocked-quantity, blocked-used and a delete step. */
export function BatchForm({ mode, used = false, components, stores, defaults, action }: BatchFormProps) {
  const [state, formAction, pending] = useActionState<BatchFormState, FormData>(action, {});
  const errors = state.fieldErrors ?? {};
  const value = (key: keyof BatchFormProps["defaults"]) => state.values?.[key] ?? defaults[key];

  if (components.length === 0) return <Alert variant="warning">Спершу додайте компонент у довідниках.</Alert>;
  if (stores.length === 0) return <Alert variant="warning">Спершу додайте магазин у довідниках.</Alert>;

  const edit = mode === "edit";
  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.alert ? <Alert variant="error">{state.alert}</Alert> : null}
      {used ? (
        <Alert variant="info">
          Партія вже використана в замовленнях: її ціну й дату закупівлі змінити не можна, а саму партію видалити не можна. Кількість можна змінити, якщо
          залишок не стане від&apos;ємним.
        </Alert>
      ) : null}

      <SelectField
        name="componentId"
        label="Компонент"
        placeholder="Оберіть компонент"
        options={components}
        defaultValue={value("componentId")}
        disabled={edit}
        error={errors.component}
      />
      <NumberField name="quantity" label="Кількість" defaultValue={value("quantity")} error={errors.quantity} />
      <MoneyField name="unitPrice" label="Ціна за шт" defaultValue={value("unitPrice")} disabled={used} error={errors.unitPrice} />
      <TextField name="purchaseDate" label="Дата закупівлі" type="date" defaultValue={value("purchaseDate")} disabled={used} error={errors.purchaseDate} />
      <SelectField name="storeId" label="Магазин" placeholder="Оберіть магазин" options={stores} defaultValue={value("storeId")} error={errors.store} />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Button type="submit" pending={pending}>
          Зберегти
        </Button>
        {edit && !used ? (
          <Link href="?confirm=delete" className="inline-flex min-h-11 items-center justify-center rounded-md border border-danger-700 px-4 text-sm font-medium text-danger-700 hover:bg-danger-50">
            Видалити партію
          </Link>
        ) : null}
      </div>
    </form>
  );
}
