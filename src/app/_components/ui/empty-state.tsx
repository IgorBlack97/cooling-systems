import type { ReactNode } from "react";

export type EmptyStateProps = { title: string; hint?: string; action?: ReactNode };

/** An empty list with a hint for the next action. */
export function EmptyState({ title, hint, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-line bg-surface px-4 py-10 text-center">
      <p className="text-base font-medium text-ink">{title}</p>
      {hint ? <p className="max-w-md text-sm text-muted">{hint}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
