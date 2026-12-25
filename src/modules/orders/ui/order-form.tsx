"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import type { FieldErrors } from "@/shared/lib/validation";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Button, buttonVariants } from "@/shared/ui/button";
import { FormAlert } from "@/shared/ui/form-alert";
import { useServerAction } from "@/shared/ui/use-server-action";
import { checkTtn, createOrder } from "../actions/create-order";
import { updateOrder } from "../actions/update-order";
import type { Order } from "../data/orders";
import { previewAmounts } from "../domain/form";
import type { OrderStatus } from "../domain/order";
import type { OrderInput } from "../domain/order-schema";
import type { PartOption } from "../domain/part-options";
import { refusal } from "../domain/rules";
import { AmountsPanel } from "./amounts-panel";
import { OrderActions } from "./order-actions";
import { OrderFields } from "./order-fields";
import { PartsSection } from "./parts-section";
import { TtnDialog } from "./ttn-dialog";

// The fields a paid order does not let change.
function amountFields(values: OrderInput): Partial<OrderInput> {
  const { kitCount, weightGrams, salePrice, gramPrice, taxPercent, taxExempt, ownerFeePerKit } = values;
  const { contractorManual, parts } = values;
  return {
    kitCount,
    weightGrams,
    salePrice,
    gramPrice,
    taxPercent,
    taxExempt,
    ownerFeePerKit,
    contractorManual,
    parts,
  };
}

// `order` is absent for a new one; `initial` then holds the defaults from the settings.
export function OrderForm({
  initial,
  options,
  order,
}: {
  initial: OrderInput;
  options: PartOption[];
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
  const byId = new Map(options.map((option) => [option.batchId, option]));
  // Locked amounts are shown as saved, never recalculated.
  const preview = previewAmounts(
    values,
    values.parts.map(({ batchId, quantity }) => ({
      ...byId.get(batchId)!,
      // An unfinished quantity costs nothing yet.
      quantity: /^\d+$/.test(quantity.trim()) ? Number(quantity) : 0,
    })),
  );

  const amounts = locked && order ? order : preview;

  function change(patch: Partial<OrderInput>) {
    setValues((current) => ({ ...current, ...patch }));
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
      // A repeated TTN is saved only after the owner confirms it.
      const found = values.ttn.trim() ? await checkTtn(values.ttn, order?.id) : [];
      if (found.length) return setDuplicates(found);
      await submit();
    });
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <Link href={order?.deletedAt ? "/orders?deleted=1" : "/orders"} className={buttonVariants({ variant: "ghost" })}>
          ← Назад
        </Link>
        <h1 className="text-2xl font-semibold">{order ? `Замовлення №${order.id}` : "Нове замовлення"}</h1>
        {order && <OrderActions order={order} />}
      </div>
      {order && locked && (
        <Alert>
          <AlertDescription>
            {order.deletedAt ? "Видалене замовлення: лише перегляд." : refusal(order, "amounts")}
          </AlertDescription>
        </Alert>
      )}
      <FormAlert message={message} fault={fault} />
      <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-6">
          <OrderFields values={values} errors={errors} onChange={change} amountsLocked={locked} readOnly={readOnly} />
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
        <aside className="flex flex-col gap-4">
          <AmountsPanel
            amounts={amounts}
            manual={values.contractorManual}
            onManual={(contractorManual) => change({ contractorManual })}
            disabled={locked}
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
          onBack={() => setDuplicates([])}
          onConfirm={() => run(submit)}
        />
      )}
    </form>
  );
}
