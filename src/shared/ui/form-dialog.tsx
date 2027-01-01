"use client";

import { type ReactNode, useState } from "react";
import type { ActionResult, FieldErrors } from "@/shared/lib/validation";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/shared/ui/dialog";
import { notify } from "@/shared/ui/toast";
import { useServerAction } from "@/shared/ui/use-server-action";

export function Modal({
  title,
  onClose,
  className,
  children,
}: {
  title: string;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={className}>
        <DialogTitle>{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}

// Keeps the outcome of one server action: field errors, a refusal or a fault.
// `done` is the confirmation shown after a success.
export function useSubmit(onDone: () => void, done: string) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const { pending, fault, run } = useServerAction();

  function submit(action: () => Promise<ActionResult>) {
    run(async () => {
      const result = await action();
      if (result.ok) {
        notify(done);
        return onDone();
      }
      setErrors(result.fieldErrors);
      setMessage(result.message);
    });
  }

  return { errors, message, pending, fault, submit };
}

export function DialogButtons({ onClose, pending, label }: { onClose: () => void; pending: boolean; label: string }) {
  return (
    <div className="flex justify-end gap-2">
      <Button type="button" variant="outline" onClick={onClose}>
        Назад
      </Button>
      <Button type="submit" disabled={pending}>
        {label}
      </Button>
    </div>
  );
}
