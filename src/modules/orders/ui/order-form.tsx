"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import type { FieldErrors } from "@/shared/lib/validation";
import { Button, buttonVariants } from "@/shared/ui/button";
import { FormAlert } from "@/shared/ui/form-alert";
import { useServerAction } from "@/shared/ui/use-server-action";
import { createOrder } from "../actions/create-order";
import { previewAmounts } from "../domain/form";
import type { OrderInput } from "../domain/order-schema";
import { AmountsPanel } from "./amounts-panel";
import { OrderFields } from "./order-fields";

export function OrderForm({ initial }: { initial: OrderInput }) {
  const router = useRouter();
  // Issued once per opened form, in the browser, so "Back" never reuses it.
  const [formKey] = useState(() => crypto.randomUUID());
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const { pending, fault, run } = useServerAction();
  const amounts = previewAmounts(values, []);

  function change(patch: Partial<OrderInput>) {
    setValues((current) => ({ ...current, ...patch }));
  }

  function save(event: FormEvent) {
    event.preventDefault();
    run(async () => {
      const result = await createOrder(formKey, values);
      if (result.ok) return router.push("/orders");
      setErrors(result.fieldErrors);
      setMessage(result.message);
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
    </form>
  );
}
