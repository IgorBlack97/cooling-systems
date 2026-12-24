"use client";

import { useState, useTransition } from "react";
import { Alert } from "../../_components/ui/alert";
import { Button } from "../../_components/ui/button";
import { markGivenAction, unmarkGivenAction } from "./actions";

/** «Віддано» / «Зняти відмітку» of one payout; a refusal of the domain is explained in place and nothing changes (AC-69). */
export function PayoutAction({ orderId, isGiven }: { orderId: string; isGiven: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = () => {
    setError(null);
    startTransition(async () => setError(((await (isGiven ? unmarkGivenAction(orderId) : markGivenAction(orderId))).error) ?? null));
  };
  return (
    <div className="flex flex-col gap-2">
      <Button variant="secondary" disabled={pending} onClick={run}>
        {isGiven ? "Зняти відмітку" : "Віддано"}
      </Button>
      {error ? <Alert variant="error">{error}</Alert> : null}
    </div>
  );
}
