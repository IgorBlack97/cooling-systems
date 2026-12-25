"use client";

import { formatMoney, parseDecimal } from "@/shared/money";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { TextField } from "@/shared/ui/form-field";
import type { Amounts } from "../domain/amounts";

function Line({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex justify-between gap-4">
      <dt>{label}</dt>
      <dd className="font-medium tabular-nums">{value ? `${formatMoney(value)} грн` : "—"}</dd>
    </div>
  );
}

export function AmountsPanel({
  amounts,
  manual,
  onManual,
  disabled,
  priced,
  error,
}: {
  amounts: Amounts | null;
  manual: string;
  onManual: (value: string) => void;
  disabled: boolean;
  // Without a sale price the negative result means nothing yet.
  priced: boolean;
  error?: string;
}) {
  const isManual = manual.trim() !== "";
  const manualValue = parseDecimal(manual)?.toString();
  const effective = isManual ? manualValue : amounts?.contractorAuto;

  return (
    <section className="flex flex-col gap-3" aria-label="Розрахунок">
      <h2 className="text-lg font-semibold">Розрахунок</h2>
      <dl className="flex flex-col gap-1">
        <Line label="Собівартість" value={amounts?.cost} />
        <Line label="Після податку" value={amounts?.afterTax} />
        <Line label="Націнка" value={amounts?.margin} />
        <Line label="Підряднику" value={effective} />
      </dl>
      {priced && amounts && Number(amounts.contractorAuto) < 0 && (
        <Alert variant="destructive">
          <AlertDescription>Комісія більша за націнку: сума від&apos;ємна.</AlertDescription>
        </Alert>
      )}
      <TextField
        label="Своя сума, грн"
        inputMode="decimal"
        value={manual}
        onChange={onManual}
        disabled={disabled}
        error={error}
      />
      {isManual && (
        <div className="flex flex-col items-start gap-2 text-sm">
          <Badge variant="outline">вручну</Badge>
          <span>Автоматична: {amounts ? `${formatMoney(amounts.contractorAuto)} грн` : "—"}</span>
          {!disabled && (
            <Button type="button" variant="outline" size="sm" onClick={() => onManual("")}>
              Повернути автоматичний
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
