"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import type { Preset } from "@/modules/presets";
import { PART_KIND_LABELS } from "@/shared/lib/parts";
import { cn } from "@/shared/lib/utils";
import { type FieldErrors, fieldErrorsFrom } from "@/shared/lib/validation";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Button, buttonVariants } from "@/shared/ui/button";
import { FormAlert } from "@/shared/ui/form-alert";
import { SelectField } from "@/shared/ui/select-field";
import { toneClass } from "@/shared/ui/tone";
import { useServerAction } from "@/shared/ui/use-server-action";
import { checkTtn, createOrder } from "../actions/create-order";
import { updateOrder } from "../actions/update-order";
import type { Order } from "../data/orders";
import { exemptionPatch, previewAmounts } from "../domain/form";
import type { OrderStatus } from "../domain/order";
import { NOT_SAVED, type OrderInput, orderSchema } from "../domain/order-schema";
import type { PartOption } from "../domain/part-options";
import { fillFromPreset, type PresetFill, refillPatch } from "../domain/preset-fill";
import { refusal } from "../domain/rules";
import { orderTone } from "../domain/tone";
import { AmountsPanel } from "./amounts-panel";
import { OrderActions } from "./order-actions";
import { OrderFields } from "./order-fields";
import { PartsSection } from "./parts-section";
import { TtnDialog } from "./ttn-dialog";

const NO_PRESET = "none";

// The fields a paid order does not let change.
function amountFields(values: OrderInput): Partial<OrderInput> {
  const { kitCount, weightGrams, salePrice, gramPrice, taxPercent, taxExempt, ownerFeePerKit } = values;
  const { extraCost, contractorManual, parts } = values;
  return {
    kitCount,
    weightGrams,
    salePrice,
    gramPrice,
    taxPercent,
    taxExempt,
    ownerFeePerKit,
    extraCost,
    contractorManual,
    parts,
  };
}

// `order` is absent for a new one; `initial` then holds the defaults from the settings.
export function OrderForm({
  initial,
  options,
  presets = [],
  order,
}: {
  initial: OrderInput;
  options: PartOption[];
  // Only a new order is filled from a preset.
  presets?: Preset[];
  order?: Order;
}) {
  const router = useRouter();
  // Issued once per opened form, in the browser, so "Back" never reuses it.
  const [formKey] = useState(() => crypto.randomUUID());
  const [typed, setValues] = useState(initial);
  // A cancelled or deleted order is only viewed; a paid one keeps its amounts.
  const readOnly = Boolean(order && refusal(order, "edit"));
  const locked = readOnly || Boolean(order && refusal(order, "amounts"));
  const values = readOnly ? initial : locked ? { ...typed, ...amountFields(initial) } : typed;
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const { pending, fault, run } = useServerAction();
  const [duplicates, setDuplicates] = useState<{ id: number; status: OrderStatus }[]>([]);
  const [preset, setPreset] = useState<Preset | null>(null);
  const [fill, setFill] = useState<PresetFill | null>(null);
  const byId = new Map(options.map((option) => [option.batchId, option]));
  // "Paid" freezes the saved amounts, so it must not be set over unsaved ones.
  const unsaved = !locked && JSON.stringify(amountFields(typed)) !== JSON.stringify(amountFields(initial));
  // Locked amounts are shown as saved, never recalculated.
  const preview = previewAmounts(
    values,
    values.parts.flatMap(({ batchId, quantity }) => {
      // The batch may be deleted in another window while its line is still here.
      const option = byId.get(batchId);
      // An unfinished quantity costs nothing yet.
      return option ? [{ ...option, quantity: /^\d+$/.test(quantity.trim()) ? Number(quantity) : 0 }] : [];
    }),
  );

  const amounts = locked && order ? order : preview;

  function change(patch: Partial<OrderInput>) {
    setValues((current) => ({ ...current, ...patch }));
  }

  function choosePreset(id: string) {
    const chosen = presets.find((item) => String(item.id) === id) ?? null;
    const next = chosen && fillFromPreset(chosen, values.kitCount, options);
    setPreset(chosen);
    setFill(next);
    // Without a preset the form keeps what it has.
    if (!next) return;
    setErrors({});
    change(next.patch);
  }

  function changeFields(patch: Partial<OrderInput>) {
    if (!preset || !fill || patch.kitCount === undefined) return change(patch);
    const next = fillFromPreset(preset, patch.kitCount, options);
    setFill(next);
    change({ ...patch, ...refillPatch(values, fill, next) });
  }

  async function submit() {
    const result = order ? await updateOrder(order.id, values) : await createOrder(formKey, values);
    if (result.ok) return router.push("/orders");
    setDuplicates([]);
    setErrors(result.fieldErrors);
    setMessage(result.message);
  }

  function save(event: FormEvent) {
    event.preventDefault();
    run(async () => {
      // The fields come first, so a repeated TTN is confirmed only once.
      const parsed = orderSchema.safeParse(values);
      setErrors(parsed.success ? {} : fieldErrorsFrom(parsed.error));
      setMessage(parsed.success ? null : NOT_SAVED);
      if (!parsed.success) return;
      // A repeated TTN is saved only after the owner confirms it.
      const found = await checkTtn(values.ttn, order?.id);
      if (found.length) return setDuplicates(found);
      await submit();
    });
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <div
        className={cn(
          "flex flex-wrap items-center gap-x-4 gap-y-3",
          order && "rounded-xl border bg-card p-4",
          order && toneClass(orderTone(order)),
        )}
      >
        <Link href={order?.deletedAt ? "/orders?deleted=1" : "/orders"} className={buttonVariants({ variant: "ghost" })}>
          ← Назад
        </Link>
        <h1 className="text-2xl font-semibold">{order ? `Замовлення №${order.id}` : "Нове замовлення"}</h1>
        {order && <OrderActions order={order} unsaved={unsaved} />}
      </div>
      {order && locked && (
        <Alert>
          <AlertDescription>
            {order.deletedAt ? "Видалене замовлення: лише перегляд." : refusal(order, "amounts")}
          </AlertDescription>
        </Alert>
      )}
      {/* The open dialog shows the fault itself. */}
      <FormAlert message={message} fault={fault && duplicates.length === 0} />
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="flex min-w-0 flex-col gap-6 rounded-xl border bg-card p-4 md:p-6">
          {presets.length > 0 && (
            <div className="flex flex-col gap-2">
              <SelectField
                label="Шаблон"
                value={preset ? String(preset.id) : NO_PRESET}
                items={[
                  { value: NO_PRESET, label: "—" },
                  ...presets.map((item) => ({ value: String(item.id), label: item.name })),
                ]}
                onChange={choosePreset}
              />
              {/* Gone once the owner edits the lines. */}
              {fill && fill.missing.length > 0 && values.parts === fill.patch.parts && (
                <Alert>
                  <AlertDescription>
                    Не вистачає на складі:{" "}
                    {fill.missing
                      .map(({ kind, quantity }) => `${PART_KIND_LABELS[kind].many.toLowerCase()} — ${quantity} шт.`)
                      .join(", ")}
                  </AlertDescription>
                </Alert>
              )}
            </div>
          )}
          <OrderFields values={values} errors={errors} onChange={changeFields}
            onTaxExempt={(taxExempt) => change(exemptionPatch(values, taxExempt, initial.taxPercent))}
            amountsLocked={locked}
            readOnly={readOnly}
          />
          <PartsSection
            options={options}
            lines={values.parts}
            errors={errors}
            onChange={(parts) => {
              // The part messages point at line numbers, which have just changed.
              setErrors({});
              change({ parts });
            }}
            locked={locked}
          />
        </div>
        <aside className="flex flex-col gap-4 rounded-xl border bg-card p-4 md:p-6 lg:sticky lg:top-8">
          <AmountsPanel
            amounts={amounts}
            manual={values.contractorManual}
            onManual={(contractorManual) => change({ contractorManual })}
            disabled={locked}
            priced={values.salePrice.trim() !== ""}
            error={errors.contractorManual}
          />
          {!readOnly && (
            <Button type="submit" disabled={pending}>
              Зберегти
            </Button>
          )}
        </aside>
      </div>
      {duplicates.length > 0 && (
        <TtnDialog
          duplicates={duplicates}
          pending={pending}
          fault={fault}
          onBack={() => setDuplicates([])}
          onConfirm={() => run(submit)}
        />
      )}
    </form>
  );
}
