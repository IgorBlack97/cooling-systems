"use client";

import { useState, useTransition } from "react";

export const FAULT_MESSAGE = "Не вдалося зв'язатися з базою. Перевірте, що Docker запущений.";

// A thrown action is a fault: it is reported in place, so the typed input stays on screen.
export function useServerAction() {
  const [pending, startTransition] = useTransition();
  const [fault, setFault] = useState(false);

  function run(action: () => Promise<void>) {
    setFault(false);
    startTransition(async () => {
      try {
        await action();
      } catch {
        setFault(true);
      }
    });
  }

  return { pending, fault, run };
}
