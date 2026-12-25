"use client";

import { type FormEvent, useState } from "react";
import type { FieldErrors } from "@/shared/lib/validation";
import { formatPlain } from "@/shared/money";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { TextField } from "@/shared/ui/form-field";
import { FAULT_MESSAGE, useServerAction } from "@/shared/ui/use-server-action";
import { saveSettings } from "../actions/save-settings";
import type { Settings } from "../domain/settings";

export function SettingsForm({ settings }: { settings: Settings }) {
  const [values, setValues] = useState({
    gramPrice: formatPlain(settings.gramPrice, 2),
    taxPercent: formatPlain(settings.taxPercent),
    ownerFeePerKit: formatPlain(settings.ownerFeePerKit, 2),
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState(false);
  const { pending, fault, run } = useServerAction();

  function change(name: keyof Settings) {
    return (value: string) => {
      setValues((current) => ({ ...current, [name]: value }));
      setSaved(false);
    };
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setSaved(false);
    run(async () => {
      const result = await saveSettings(values);
      setErrors(result.ok ? {} : result.fieldErrors);
      setSaved(result.ok);
    });
  }

  return (
    <form onSubmit={submit} className="flex max-w-sm flex-col gap-4">
      {fault && (
        <Alert variant="destructive">
          <AlertDescription>{FAULT_MESSAGE}</AlertDescription>
        </Alert>
      )}
      <TextField
        label="Ціна грама друку, грн"
        inputMode="decimal"
        value={values.gramPrice}
        onChange={change("gramPrice")}
        error={errors.gramPrice}
      />
      <TextField
        label="Податок, %"
        inputMode="decimal"
        value={values.taxPercent}
        onChange={change("taxPercent")}
        error={errors.taxPercent}
      />
      <TextField
        label="Комісія за комплект, грн"
        inputMode="decimal"
        value={values.ownerFeePerKit}
        onChange={change("ownerFeePerKit")}
        error={errors.ownerFeePerKit}
      />
      <Button type="submit" disabled={pending} className="self-start">
        Зберегти
      </Button>
      {saved && (
        <Alert>
          <AlertDescription>Збережено. Нові ставки діятимуть для нових замовлень.</AlertDescription>
        </Alert>
      )}
    </form>
  );
}
