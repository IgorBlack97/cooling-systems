"use client";

import { useState, useTransition } from "react";
import { NO_SESSION } from "@/shared/lib/no-session";

export type Fault = "database" | "session";

// A thrown action is a fault: it is reported in place, so the typed input stays on screen.
export function useServerAction() {
  const [pending, startTransition] = useTransition();
  const [fault, setFault] = useState<Fault | null>(null);

  function run(action: () => Promise<void>) {
    setFault(null);
    startTransition(async () => {
      try {
        await action();
      } catch (error) {
        setFault(error instanceof Error && error.message === NO_SESSION ? "session" : "database");
      }
    });
  }

  return { pending, fault, run };
}
