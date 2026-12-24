"use client";

import { useActionState } from "react";
import { Alert } from "../../_components/ui/alert";
import { Button } from "../../_components/ui/button";
import { MoneyField } from "../../_components/ui/money-field";
import { NumberField } from "../../_components/ui/number-field";

export type SettingsFormState = {
  fieldErrors?: { taxCoeff?: string; pricePerGram?: string };
  /** A failure that is not about one field. */
  alert?: string;
  saved?: boolean;
  /** What was typed, so a refused save does not wipe the form. */
  values?: { taxCoeff: string; pricePerGram: string };
};

export type SettingsFormProps = {
  defaults: { taxCoeff: string; pricePerGram: string };
  action: (previous: SettingsFormState, formData: FormData) => Promise<SettingsFormState>;
};

/** SCR-09: the two global settings. They only apply to orders created afterwards (AC-47, AC-49). */
export function SettingsForm({ defaults, action }: SettingsFormProps) {
  const [state, formAction, pending] = useActionState<SettingsFormState, FormData>(action, {});
  const value = state.values ?? defaults;
  const errors = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.alert ? <Alert variant="error">{state.alert}</Alert> : null}
      {state.saved ? <Alert variant="success">Збережено, діє для нових замовлень</Alert> : null}
      <NumberField name="taxCoeff" label="Коефіцієнт податку" step="0.01" defaultValue={value.taxCoeff} error={errors.taxCoeff} />
      <MoneyField name="pricePerGram" label="Ціна грама друку" defaultValue={value.pricePerGram} error={errors.pricePerGram} />
      <p className="text-sm text-muted">Діє лише на нові замовлення: уже створені лишаються зі своїми значеннями.</p>
      <div>
        <Button type="submit" pending={pending}>
          Зберегти
        </Button>
      </div>
    </form>
  );
}
