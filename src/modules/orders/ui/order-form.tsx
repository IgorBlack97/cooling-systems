"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import type { Preset } from "@/modules/presets";
import { PART_KIND_LABELS } from "@/shared/lib/parts";
import { formatMoney } from "@/shared/money";
import { cn } from "@/shared/lib/utils";
import { type FieldErrors, fieldErrorsFrom } from "@/shared/lib/validation";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Button, buttonVariants } from "@/shared/ui/button";
import { FormAlert } from "@/shared/ui/form-alert";
import { forgetScroll } from "@/shared/ui/record-table";
import { SelectField } from "@/shared/ui/select-field";
import { notify } from "@/shared/ui/toast";
import { toneClass } from "@/shared/ui/tone";
import { UnsavedGuard } from "@/shared/ui/unsaved-guard";
import { useServerAction } from "@/shared/ui/use-server-action";
import { checkTtn, createOrder } from "../actions/create-order";
import { updateOrder } from "../actions/update-order";
import type { Order } from "../data/orders";
import { contractorAmount, exemptionPatch, previewAmounts } from "../domain/form";
import type { OrderStatus } from "../domain/order";
import { NOT_SAVED, type OrderInput, orderSchema } from "../domain/order-schema";
import type { PartOption } from "../domain/part-options";
import { fillFromPreset, type MissingParts, type PresetFill, refillPatch } from "../domain/preset-fill";
import { refusal } from "../domain/rules";
import { orderTone } from "../domain/tone";
import { AmountsPanel } from "./amounts-panel";
import { useListAddress } from "./list-address";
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
  missing = [],
  order,
  history,
}: {
  initial: OrderInput;
  options: PartOption[];
  // Only a new order is filled from a preset.
  presets?: Preset[];
  // Parts of a duplicated order that the stock no longer has.
  missing?: MissingParts;
  order?: Order;
  // Shown beside a saved order.
  history?: ReactNode;
}) {
  const router = useRouter();
  const listAddress = useListAddress();
  const form = useRef<HTMLFormElement>(null);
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
  const dirty = !readOnly && JSON.stringify(values) !== JSON.stringify(initial);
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
  const contractor = contractorAmount(values.contractorManual, amounts);
  // Shown until the owner edits the lines.
  const lacking = fill ? (values.parts === fill.patch.parts ? fill.missing : []) : values.parts === initial.parts ? missing : [];

  // The button may be far below the mistake, above all on a phone.
  useEffect(() => {
    const invalid = form.current?.querySelector<HTMLElement>("[aria-invalid=true]");
    if (Object.keys(errors).length > 0 && invalid) {
      invalid.focus({ preventScroll: true });
      invalid.scrollIntoView({ block: "center" });
    } else if (message || fault) {
      form.current?.scrollIntoView({ block: "start" });
    }
  }, [errors, message, fault]);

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
    if (result.ok) {
      notify("Замовлення збережене");
      if (order) return router.push(listAddress);
      // A filter or an old scroll place could hide the new order.
      forgetScroll("/orders");
      return router.push("/orders");
    }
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
    <form ref={form} onSubmit={save} className="flex flex-col gap-4">
      <UnsavedGuard dirty={dirty} />
      <div
        className={cn(
          "flex flex-wrap items-center gap-x-4 gap-y-3",
          order && "rounded-xl border bg-card p-4",
          order && toneClass(orderTone(order)),
        )}
      >
        <Link href={order?.deletedAt && !listAddress.includes("deleted=1") ? "/orders?deleted=1" : listAddress} className={buttonVariants({ variant: "ghost" })}>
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
            <SelectField
              label="Шаблон"
              value={preset ? String(preset.id) : NO_PRESET}
              items={[
                { value: NO_PRESET, label: "—" },
                ...presets.map((item) => ({ value: String(item.id), label: item.name })),
              ]}
              onChange={choosePreset}
            />
          )}
          {lacking.length > 0 && (
            <Alert>
              <AlertDescription>
                Не вистачає на складі:{" "}
                {lacking
                  .map(({ kind, quantity }) => `${PART_KIND_LABELS[kind].many.toLowerCase()} — ${quantity} шт.`)
                  .join(", ")}
              </AlertDescription>
            </Alert>
          )}
          <OrderFields
            values={values}
            errors={errors}
            onChange={changeFields}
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
        {/* On a wide screen the calculation stays in sight and a long history scrolls under it. */}
        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-8 lg:max-h-[calc(100dvh-4rem)]">
          <div className="flex shrink-0 flex-col gap-4 rounded-xl border bg-card p-4 md:p-6">
            <AmountsPanel
              amounts={amounts}
              manual={values.contractorManual}
              onManual={(contractorManual) => change({ contractorManual })}
              disabled={locked}
              priced={values.salePrice.trim() !== ""}
              error={errors.contractorManual}
            />
            {!readOnly && (
              <Button type="submit" disabled={pending} className="max-lg:hidden">
                Зберегти
              </Button>
            )}
          </div>
          {history}
        </aside>
      </div>
      {/* Where the calculation goes under the form, the sum and the button stay in sight. */}
      {!readOnly && (
        <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-3 rounded-xl border bg-card p-3 shadow-lg md:bottom-4 lg:hidden">
          <span className="text-sm">
            Підряднику <strong className="block text-base tabular-nums">{contractor ? `${formatMoney(contractor)} грн` : "—"}</strong>
          </span>
          <Button type="submit" disabled={pending}>
            Зберегти
          </Button>
        </div>
      )}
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
