"use client";

import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import { FormAlert } from "@/shared/ui/form-alert";
import type { Fault } from "@/shared/ui/use-server-action";
import { type OrderStatus, STATUS_LABELS } from "../domain/order";

export function TtnDialog({
  duplicates,
  pending,
  fault,
  onBack,
  onConfirm,
}: {
  duplicates: { id: number; status: OrderStatus }[];
  pending: boolean;
  fault: Fault | null;
  onBack: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onBack()}>
      <DialogContent>
        <DialogTitle>Такий ТТН уже є</DialogTitle>
        <DialogDescription>
          {duplicates.map(({ id, status }) => (
            <span key={id} className="block">
              Замовлення №{id}, стан «{STATUS_LABELS[status].toLowerCase()}».
            </span>
          ))}
        </DialogDescription>
        <FormAlert fault={fault} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onBack}>
            Назад
          </Button>
          <Button type="button" disabled={pending} onClick={onConfirm}>
            Зберегти все одно
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
