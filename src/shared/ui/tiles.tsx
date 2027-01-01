import { cn } from "@/shared/lib/utils";

export type Tile = { label: string; value: string; note?: string; className?: string };

// Numbers worth seeing first, each with its name.
export function Tiles({ items, className }: { items: Tile[]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5", className)}>
      {items.map(({ label, value, note, className: tileClass }) => (
        <div key={label} className={cn("flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-3 md:p-4", tileClass)}>
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="text-lg font-semibold wrap-anywhere md:text-xl">{value}</dd>
          {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}
