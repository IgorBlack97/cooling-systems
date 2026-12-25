"use client";

import type { FieldErrors } from "@/shared/lib/validation";
import { Checkbox } from "@/shared/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/shared/ui/field";
import { TextField } from "@/shared/ui/form-field";
import { Label } from "@/shared/ui/label";
import { SelectField } from "@/shared/ui/select-field";
import { Textarea } from "@/shared/ui/textarea";
import { SOURCE_LABELS, SOURCES } from "../domain/order";
import type { OrderInput } from "../domain/order-schema";

const NO_SOURCE = "none";
const SOURCE_ITEMS = [
  { value: NO_SOURCE, label: "—" },
  ...SOURCES.map((source) => ({ value: source, label: SOURCE_LABELS[source] })),
];

export function OrderFields({
  values,
  errors,
  onChange,
  onTaxExempt,
  // Money and parts of a paid order.
  amountsLocked,
  // Everything of a cancelled or deleted order.
  readOnly,
}: {
  values: OrderInput;
  errors: FieldErrors;
  onChange: (patch: Partial<OrderInput>) => void;
  onTaxExempt: (taxExempt: boolean) => void;
  amountsLocked: boolean;
  readOnly: boolean;
}) {
  const text = (name: "ttn" | "kitName" | "customerName" | "phone", label: string) => (
    <TextField
      label={label}
      value={values[name]}
      onChange={(value) => onChange({ [name]: value })}
      error={errors[name]}
      disabled={readOnly}
    />
  );
  const money = (
    name: "weightGrams" | "salePrice" | "gramPrice" | "ownerFeePerKit" | "extraCost" | "kitCount",
    label: string,
  ) => (
    <TextField
      label={label}
      inputMode="decimal"
      value={values[name]}
      onChange={(value) => onChange({ [name]: value })}
      error={errors[name]}
      disabled={amountsLocked || readOnly}
    />
  );

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {text("ttn", "ТТН*")}
      {text("kitName", "Назва комплекту")}
      {text("customerName", "Клієнт")}
      {text("phone", "Телефон")}
      <SelectField
        label="Джерело"
        value={values.source || NO_SOURCE}
        items={SOURCE_ITEMS}
        onChange={(value) => onChange({ source: SOURCES.find((source) => source === value) ?? "" })}
        error={errors.source}
        disabled={readOnly}
      />
      <Field data-invalid={errors.comment ? true : undefined}>
        <FieldLabel htmlFor="comment">Коментар</FieldLabel>
        <Textarea
          id="comment"
          value={values.comment}
          onChange={(event) => onChange({ comment: event.target.value })}
          disabled={readOnly}
        />
        <FieldError>{errors.comment}</FieldError>
      </Field>
      {money("kitCount", "Комплектів*")}
      {money("weightGrams", "Вага, г*")}
      {money("salePrice", "Ціна продажу, грн*")}
      {money("gramPrice", "Ціна грама, грн")}
      <div className="flex flex-col gap-2">
        <TextField
          label="Податок, %"
          inputMode="decimal"
          // The order keeps its rate while the exemption shows zero.
          value={values.taxExempt ? "0" : values.taxPercent}
          onChange={(taxPercent) => onChange({ taxPercent })}
          error={errors.taxPercent}
          disabled={values.taxExempt || amountsLocked || readOnly}
        />
        <Label>
          <Checkbox
            checked={values.taxExempt}
            onCheckedChange={onTaxExempt}
            disabled={amountsLocked || readOnly}
          />
          без податку
        </Label>
      </div>
      {money("ownerFeePerKit", "Комісія за комплект, грн")}
      {money("extraCost", "Додаткові витрати, грн")}
    </div>
  );
}
