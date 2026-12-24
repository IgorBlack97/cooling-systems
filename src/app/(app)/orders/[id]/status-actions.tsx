"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Alert } from "../../../_components/ui/alert";
import { Button } from "../../../_components/ui/button";
import { MoneyField } from "../../../_components/ui/money-field";
import { TextField } from "../../../_components/ui/text-field";
import { type ActionResult, setDeliveryAction, setLossAction, setPaymentAction } from "./actions";

export type StatusActionsProps = {
  orderId: string;
  payment: "paid" | "unpaid";
  delivery: "not_shipped" | "shipped" | "received";
  trackingNumber: string | null;
  /** The payout of this order is already given: unmarking «оплачено» needs a confirmation (AC-54). */
  payoutGiven: boolean;
};

const LINK_BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-canvas";

/** Payment and delivery marks. Every refusal of the domain is shown here and nothing changes (AC-24, AC-56). */
export function StatusActions({ orderId, payment, delivery, trackingNumber, payoutGiven }: StatusActionsProps) {
  const [tracking, setTracking] = useState(trackingNumber ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (change: () => Promise<ActionResult>) => {
    setError(null);
    startTransition(async () => setError((await change()).error ?? null));
  };

  return (
    <div className="flex flex-col gap-4">
      {error ? <Alert variant="error">{error}</Alert> : null}

      <div className="flex flex-wrap gap-2">
        {payment === "unpaid" ? (
          <Button variant="secondary" disabled={pending} onClick={() => run(() => setPaymentAction(orderId, true))}>
            Відмітити оплачено
          </Button>
        ) : payoutGiven ? (
          <Link href="?confirm=unpay" className={LINK_BUTTON}>
            Зняти оплату
          </Link>
        ) : (
          <Button variant="secondary" disabled={pending} onClick={() => run(() => setPaymentAction(orderId, false))}>
            Зняти оплату
          </Button>
        )}
      </div>

      <TextField name="trackingNumber" label="ТТН" value={tracking} onChange={(event) => setTracking(event.target.value)} hint="Необов'язково: готівку й магазин можна без ТТН" />

      <div className="flex flex-wrap gap-2">
        {delivery === "not_shipped" ? (
          <Button variant="secondary" disabled={pending} onClick={() => run(() => setDeliveryAction(orderId, "shipped", tracking))}>
            Відмітити відправлено
          </Button>
        ) : null}
        {delivery !== "received" ? (
          <Button variant="secondary" disabled={pending} onClick={() => run(() => setDeliveryAction(orderId, "received", tracking))}>
            Відмітити отримано
          </Button>
        ) : null}
        {delivery !== "not_shipped" ? (
          <Button variant="secondary" disabled={pending} onClick={() => run(() => setDeliveryAction(orderId, "not_shipped", tracking))}>
            Зняти відправлено
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** The loss of a cancelled order: its own field, never part of the payout or the balance (AC-33). */
export function LossForm({ orderId, lossText }: { orderId: string; lossText: string }) {
  const [value, setValue] = useState(lossText);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        startTransition(async () => setError((await setLossAction(orderId, value)).error ?? null));
      }}
    >
      <MoneyField name="loss" label="Збиток" value={value} error={error ?? undefined} onChange={(event) => setValue(event.target.value)} />
      <div>
        <Button type="submit" pending={pending}>
          Зберегти збиток
        </Button>
      </div>
    </form>
  );
}
