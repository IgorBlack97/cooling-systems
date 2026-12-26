"use client";

import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { FormAlert } from "@/shared/ui/form-alert";
import { useServerAction } from "@/shared/ui/use-server-action";
import { dismissWarning } from "../actions/dismiss-warning";

export function DismissWarningButton({ orderId }: { orderId: number }) {
  const [message, setMessage] = useState<string | null>(null);
  const { pending, fault, run } = useServerAction();

  function dismiss() {
    setMessage(null);
    run(async () => {
      const result = await dismissWarning(orderId);
      if (!result.ok) setMessage(result.message);
    });
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button variant="outline" size="sm" disabled={pending} onClick={dismiss}>
        Прибрати
      </Button>
      <FormAlert message={message} fault={fault} />
    </div>
  );
}
