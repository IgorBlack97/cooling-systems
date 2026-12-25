"use client";

import { cn } from "@/shared/lib/utils";
import { ToneDot } from "@/shared/ui/tone";
import type { ListFilters } from "../domain/list-filters";
import { ORDER_TONES, type OrderTone, TONE_FILTERS, TONE_LABELS } from "../domain/tone";

// The colours of the rows, each with the number of its orders. A click shows only that colour.
export function ToneFilter({
  counts,
  filters,
  onChange,
}: {
  counts: Record<OrderTone, number>;
  filters: ListFilters;
  onChange: (patch: Partial<ListFilters>) => void;
}) {
  return (
    <div role="group" aria-label="Швидкі фільтри" className="flex flex-wrap gap-2">
      {ORDER_TONES.map((tone) => {
        const { status, paid } = TONE_FILTERS[tone];
        const active = !filters.deleted && filters.status === status && filters.paid === paid;
        return (
          <button
            key={tone}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(active ? { status: undefined, paid: undefined } : { status, paid, deleted: false })}
            className={cn(
              "flex h-10 cursor-pointer items-center gap-2 rounded-full border bg-card px-3 text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 md:h-8",
              active && "border-primary bg-accent font-medium ring-1 ring-primary",
            )}
          >
            <ToneDot tone={tone} />
            {TONE_LABELS[tone]}
            <span className="text-muted-foreground tabular-nums">{counts[tone]}</span>
          </button>
        );
      })}
    </div>
  );
}
