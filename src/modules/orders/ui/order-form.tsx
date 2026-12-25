"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import type { FieldErrors } from "@/shared/lib/validation";
import { Button, buttonVariants } from "@/shared/ui/button";
import { FormAlert } from "@/shared/ui/form-alert";
import { useServerAction } from "@/shared/ui/use-server-action";
import { checkTtn, createOrder } from "../actions/create-order";
import { previewAmounts } from "../domain/form";
import type { OrderStatus } from "../domain/order";
import type { OrderInput } from "../domain/order-schema";
import type { PartOption } from "../domain/part-options";
import { AmountsPanel } from "./amounts-panel";
import { OrderFields } from "./order-fields";
import { PartsSection } from "./parts-section";
import { TtnDialog } from "./ttn-dialog";

export function OrderForm({ initial, options }: { initial: OrderInput; options: PartOption[] }) {
  const router = useRouter();
  // Issued once per opened form, in the browser, so "Back" never reuses it.
  const [formKey] = useState(() => crypto.randomUUID());
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const { pending, fault, run } = useServerAction();
  const [duplicates, setDuplicates] = useState<{ id: number; status: OrderStatus }[]>([]);
  const byId = new Map(options.map((option) => [option.batchId, option]));
  const amounts = previewAmounts(
    values,
    values.parts.map(({ batchId, quantity }) => ({
      ...byId.get(batchId)!,
      // An unfinished quantity costs nothing yet.
      quantity: /^\d+$/.test(quantity.trim()) ? Number(quantity) : 0,
    })),
  );

  function change(patch: Partial<OrderInput>) {
    setValues((current) => ({ ...current, ...patch }));
  }

  async function submit() {
    const result = await createOrder(formKey, values);
    if (result.ok) return router.push("/orders");
    setDuplicates([]);
    setErrors(result.fieldErrors);
    setMessage(result.message);
  }

  function save(event: FormEvent) {
    event.preventDefault();
    run(async () => {
      // A repeated TTN is saved only after the owner confirms it.
      const found = values.ttn.trim() ? await checkTtn(values.ttn) : [];
      if (found.length) return setDuplicates(found);
      await submit();
    });
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <Link href="/orders" className={buttonVariants({ variant: "ghost" })}>
          ← Назад
        </Link>
        <h1 className="text-2xl font-semibold">Нове замовлення</h1>
      </div>
      <FormAlert message={message} fault={fault} />
      <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-6">
          <OrderFields values={values} errors={errors} onChange={change} amountsLocked={false} readOnly={false} />
          <PartsSection
            options={options}
            lines={values.parts}
            errors={errors}
            onChange={(parts) => {
              // The part messages point at line numbers, which have just changed.
              setErrors({});
              change({ parts });
            }}
            locked={false}
          />
        </div>
        <aside className="flex flex-col gap-4">
          <AmountsPanel
            amounts={amounts}
            manual={values.contractorManual}
            onManual={(contractorManual) => change({ contractorManual })}
            disabled={false}
            error={errors.contractorManual}
          />
          <Button type="submit" disabled={pending}>
            Зберегти
          </Button>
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
