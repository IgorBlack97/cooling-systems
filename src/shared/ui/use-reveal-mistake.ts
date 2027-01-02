"use client";

import { type RefObject, useEffect } from "react";
import type { FieldErrors } from "@/shared/lib/validation";
import type { Fault } from "@/shared/ui/use-server-action";

// The button may be far below the mistake, above all on a phone.
export function useRevealMistake(
  form: RefObject<HTMLFormElement | null>,
  { errors, message, fault }: { errors: FieldErrors; message: string | null; fault: Fault | null },
) {
  useEffect(() => {
    const invalid = form.current?.querySelector<HTMLElement>("[aria-invalid=true]");
    if (!fault && Object.keys(errors).length > 0 && invalid) {
      invalid.focus({ preventScroll: true });
      invalid.scrollIntoView({ block: "center" });
    } else if (message || fault) {
      form.current?.scrollIntoView({ block: "start" });
    }
  }, [form, errors, message, fault]);
}
