"use client";

import { type ReactNode, useRef, useState } from "react";
import type { ActionResult, FieldErrors } from "@/shared/lib/validation";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/shared/ui/dialog";
import { SheetContent } from "@/shared/ui/sheet";
import { notify } from "@/shared/ui/toast";
import { useRevealMistake } from "@/shared/ui/use-reveal-mistake";
import { useServerAction } from "@/shared/ui/use-server-action";

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}

// For a form, which may be taller than the screen; a short question stays a Modal.
export function Panel({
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
      <SheetContent title={title} className={className}>
        {children}
      </SheetContent>
    </Dialog>
  );
}

// Keeps the outcome of one server action: field errors, a refusal or a fault.
// `done` is the confirmation shown after a success; `form` goes to the form, to scroll to what is wrong.
export function useSubmit(onDone: () => void, done: string) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const { pending, fault, run } = useServerAction();
  const form = useRef<HTMLFormElement>(null);
  useRevealMistake(form, { errors, message, fault });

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

  return { form, errors, message, pending, fault, submit };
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
