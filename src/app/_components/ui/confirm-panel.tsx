import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "./button";

export type ConfirmPanelProps = {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  /** Cancel link label, «Не скасовувати» by default. */
  cancelLabel?: string;
  /** Where the confirming form posts, or a Server Action. */
  action: string | ((formData: FormData) => void | Promise<void>);
  /** Where «cancel» leads; the action is then simply not executed. */
  cancelHref: string;
  variant?: "primary" | "danger";
  pending?: boolean;
};

/**
 * A confirmation step on the screen itself, not a modal dialog (ux-flows has no dialogs).
 * Without pressing confirm nothing happens; cancel only leaves the panel.
 */
export function ConfirmPanel({ title, children, confirmLabel, cancelLabel = "Не скасовувати", action, cancelHref, variant = "danger", pending }: ConfirmPanelProps) {
  return (
    <section role="group" aria-label={title} className="rounded-lg border border-danger-700/40 bg-danger-50 p-4">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <div className="mt-2 text-sm text-ink">{children}</div>
      <form method="post" action={action} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <Button type="submit" variant={variant} pending={pending}>
          {confirmLabel}
        </Button>
        <Link href={cancelHref} className="inline-flex min-h-11 items-center justify-center rounded-md border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-canvas">
          {cancelLabel}
        </Link>
      </form>
    </section>
  );
}
