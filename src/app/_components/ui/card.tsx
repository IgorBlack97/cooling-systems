import type { ReactNode } from "react";

/** A container of one section of a screen. */
export function Card({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-line bg-surface p-4 ${className}`}>
      {title ? <h2 className="mb-3 text-base font-semibold text-ink">{title}</h2> : null}
      {children}
    </section>
  );
}
