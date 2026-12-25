"use client";

import { ChevronRight, Phone } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import type { FieldErrors } from "@/shared/lib/validation";
import { cn } from "@/shared/lib/utils";
import { buttonVariants } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { CopyButton } from "@/shared/ui/copy-button";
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

const RATE_FIELDS = ["gramPrice", "taxPercent", "ownerFeePerKit"];

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="grid items-start gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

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
  const text = (name: "ttn" | "kitName" | "customerName" | "phone", label: string, actions?: ReactNode) => (
    <TextField
      label={label}
      value={values[name]}
      onChange={(value) => onChange({ [name]: value })}
      error={errors[name]}
      disabled={readOnly}
      type={name === "phone" ? "tel" : undefined}
      actions={actions}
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
  const dialled = values.phone.replace(/[^\d+]/g, "");

  return (
    <>
      <Block title="Клієнт">
        {text("ttn", "ТТН*", values.ttn.trim() && <CopyButton value={values.ttn} label="Скопіювати ТТН" />)}
        {text("customerName", "Клієнт")}
        {text(
          "phone",
          "Телефон",
          dialled && (
            <>
              <CopyButton value={values.phone} label="Скопіювати номер" />
              <a
                href={`tel:${dialled}`}
                aria-label="Подзвонити"
                title="Подзвонити"
                className={cn(
                  buttonVariants({ variant: "ghost", size: "icon-sm" }),
                  "text-muted-foreground max-md:size-9",
                )}
              >
                <Phone aria-hidden />
              </a>
            </>
          ),
        )}
        <SelectField
          label="Джерело"
          value={values.source || NO_SOURCE}
          items={SOURCE_ITEMS}
          onChange={(value) => onChange({ source: SOURCES.find((source) => source === value) ?? "" })}
          error={errors.source}
          disabled={readOnly}
        />
        <Field data-invalid={errors.comment ? true : undefined} className="sm:col-span-2">
          <FieldLabel htmlFor="comment">Коментар</FieldLabel>
          <Textarea
            id="comment"
            aria-invalid={errors.comment ? true : undefined}
            value={values.comment}
            onChange={(event) => onChange({ comment: event.target.value })}
            disabled={readOnly}
          />
          <FieldError>{errors.comment}</FieldError>
        </Field>
      </Block>
      <Block title="Комплект і ціна">
        {text("kitName", "Назва комплекту")}
        {money("kitCount", "Комплектів*")}
        {money("weightGrams", "Вага, г*")}
        {money("salePrice", "Ціна продажу, грн*")}
        {money("extraCost", "Додаткові витрати, грн")}
      </Block>
      <Rates values={values} invalid={RATE_FIELDS.some((name) => errors[name])}>
        {money("gramPrice", "Ціна грама, грн")}
        {money("ownerFeePerKit", "Комісія за комплект, грн")}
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
            <Checkbox checked={values.taxExempt} onCheckedChange={onTaxExempt} disabled={amountsLocked || readOnly} />
            без податку
          </Label>
        </div>
      </Rates>
    </>
  );
}

// Rarely changed, so only a summary is shown until it is opened or holds a mistake.
function Rates({ values, invalid, children }: { values: OrderInput; invalid: boolean; children: ReactNode }) {
  const [opened, setOpened] = useState(false);
  const contentId = useId();
  const expanded = opened || invalid;
  const tax = values.taxExempt ? "без податку" : `податок ${values.taxPercent || "—"}%`;

  return (
    <section className="flex flex-col gap-4 rounded-lg border p-3">
      <h2>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={() => setOpened(!expanded)}
          className="flex w-full cursor-pointer items-center gap-2 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <ChevronRight
            aria-hidden
            className={cn("size-5 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-90")}
          />
          <span className="flex flex-wrap items-baseline gap-x-3">
            <span className="font-semibold">Ставки</span>
            <span className="text-sm text-muted-foreground">
              грам {values.gramPrice || "—"} грн · {tax} · комісія {values.ownerFeePerKit || "—"} грн
            </span>
          </span>
        </button>
      </h2>
      <div id={contentId} hidden={!expanded} className="grid items-start gap-4 sm:grid-cols-2">
        {children}
      </div>
    </section>
  );
}
