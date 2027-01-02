"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ActionResult } from "@/shared/lib/validation";
import { Badge } from "@/shared/ui/badge";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import { FormAlert } from "@/shared/ui/form-alert";
import { Label } from "@/shared/ui/label";
import { notify } from "@/shared/ui/toast";
import { useServerAction } from "@/shared/ui/use-server-action";
import { cancelOrder, deleteOrder, setOrderPaid } from "../actions/close-order";
import { setOrderStatus } from "../actions/update-order";
import type { Order } from "../data/orders";
import { STATUS_LABELS } from "../domain/order";
import { refusal } from "../domain/rules";
import { useListAddress } from "./list-address";
import { StatusSelect } from "./status-select";

const CONFIRMATIONS = {
  cancel: {
    title: "Скасувати замовлення",
    text: "Запчастини повернуться на склад, суми стануть 0. Відновити не можна.",
    button: "Скасувати",
    done: "Замовлення скасоване",
    action: cancelOrder,
  },
  delete: {
    title: "Видалити замовлення",
    text: "Воно зникне зі списку й боргу. Відновити не можна.",
    button: "Видалити",
    done: "Замовлення видалене",
    action: deleteOrder,
  },
};

// The switches and buttons of a saved order. They act at once, without "Save".
export function OrderActions({ order, unsaved }: { order: Order; unsaved: boolean }) {
  const router = useRouter();
  const listAddress = useListAddress();
  const [confirming, setConfirming] = useState<keyof typeof CONFIRMATIONS | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const { pending, fault, run } = useServerAction();

  function act(action: () => Promise<ActionResult>, done = "Збережено", leave = false) {
    setMessage(null);
    run(async () => {
      const result = await action();
      setConfirming(null);
      if (!result.ok) return setMessage(result.message);
      notify(done);
      if (leave) router.push(listAddress);
    });
  }

  // A deleted order is only viewed, as it was when it was deleted.
  if (order.deletedAt) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="destructive">Видалене</Badge>
        <Badge variant="secondary">{STATUS_LABELS[order.status]}</Badge>
        {order.status !== "cancelled" && (
          <Badge variant="outline">{order.paidAt ? "Виплачено підряднику" : "Не виплачено"}</Badge>
        )}
      </div>
    );
  }

  const confirmation = confirming && CONFIRMATIONS[confirming];

  return (
    <div className="flex flex-1 flex-wrap items-center gap-4">
      {refusal(order, "status") ? (
        <Badge variant="destructive" className="bg-card dark:bg-card">
          Скасоване
        </Badge>
      ) : (
        <>
          <StatusSelect
            order={order}
            disabled={pending}
            onChange={(status) => act(() => setOrderStatus(order.id, status))}
          />
          {!refusal(order, "paid") && (
            <>
              <Label>
                <Checkbox
                  className="bg-card"
                  checked={Boolean(order.paidAt)}
                  disabled={pending || unsaved}
                  onCheckedChange={(paid) => act(() => setOrderPaid(order.id, paid))}
                />
                Виплачено підряднику
              </Label>
              {unsaved && <span className="text-sm text-muted-foreground">Спершу збережіть зміни</span>}
            </>
          )}
        </>
      )}
      <div className="ml-auto flex flex-wrap justify-end gap-2">
        <Link href={`/orders/new?from=${order.id}`} className={buttonVariants({ variant: "outline" })}>
          Дублювати
        </Link>
        {!refusal(order, "cancel") && (
          <Button type="button" variant="outline" onClick={() => setConfirming("cancel")}>
            Скасувати
          </Button>
        )}
        <Button type="button" variant="destructive" onClick={() => setConfirming("delete")}>
          Видалити
        </Button>
      </div>
      <FormAlert message={message} fault={confirming ? null : fault} />
      {confirmation && (
        <Dialog open onOpenChange={(open) => !open && setConfirming(null)}>
          <DialogContent>
            <DialogTitle>
              {confirmation.title} №{order.id}?
            </DialogTitle>
            <DialogDescription>{confirmation.text}</DialogDescription>
            <FormAlert fault={fault} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setConfirming(null)}>
                Назад
              </Button>
              <Button type="button" disabled={pending} onClick={() => act(() => confirmation.action(order.id), confirmation.done, true)}>
                {confirmation.button}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
