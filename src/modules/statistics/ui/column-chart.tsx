import { cn } from "@/shared/lib/utils";
import { axisTicks } from "../domain/scale";
import { showCompact } from "./format";

// In this order the neighbours stay apart for a colour-blind reader, so the order is not to be changed.
const COLORS = ["bg-chart-1", "bg-chart-2", "bg-chart-3"];
export const MAX_SERIES = COLORS.length;

export type Series = { label: string; values: (number | null)[] };

// Columns side by side, or on top of each other when the series are parts of one sum.
// Every number is also in a table of the page, so the chart itself is one picture for a screen reader.
export function ColumnChart({
  title,
  categories,
  series,
  stacked = false,
  format,
}: {
  title: string;
  categories: { short: string; full: string }[];
  // At most MAX_SERIES.
  series: Series[];
  stacked?: boolean;
  format: (value: number) => string;
}) {
  const columns = categories.map((_, index) => {
    let [up, down] = [0, 0];
    return series.map(({ values }) => {
      const value = values[index] ?? 0;
      if (!stacked) return { from: Math.min(0, value), to: Math.max(0, value) };
      // What is below zero goes down from the axis and takes nothing from the rest.
      if (value < 0) return { from: (down += value), to: down - value };
      return { from: up, to: (up += value) };
    });
  });
  const ticks = axisTicks(columns.flat().flatMap(({ from, to }) => [from, to]));
  const [low, high] = [ticks[0], ticks[ticks.length - 1]];
  const place = (value: number) => ((value - low) / (high - low)) * 100;

  return (
    <figure className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-3 md:p-4">
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span className="font-semibold">{title}</span>
        {series.length > 1 && (
          <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {series.map(({ label }, index) => (
              <span key={label} className="flex items-center gap-1.5">
                <span aria-hidden className={cn("size-2.5 rounded-xs", COLORS[index])} />
                {label}
              </span>
            ))}
          </span>
        )}
      </figcaption>

      <div role="img" aria-label={`${title}: графік, числа є в таблицях на цій сторінці`} className="flex gap-2 text-xs text-muted-foreground">
        <div className="relative my-2 h-44 w-12 shrink-0 tabular-nums">
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 translate-y-1/2 whitespace-nowrap" style={{ bottom: `${place(tick)}%` }}>
              {showCompact(tick)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative my-2 h-44">
            {ticks.map((tick) => (
              <div
                key={tick}
                className={cn("absolute inset-x-0 border-t", tick === 0 && "border-muted-foreground/50")}
                style={{ bottom: `${place(tick)}%` }}
              />
            ))}
            <div className="absolute inset-0 flex">
              {categories.map(({ full }, index) => (
                <div key={full} className="group relative flex min-w-0 flex-1 justify-center gap-0.5 px-0.5 hover:bg-foreground/5">
                  {columns[index].map(({ from, to }, position) => (
                    <div
                      key={series[position].label}
                      className={cn("h-full max-w-6", stacked ? "absolute w-3/5" : "relative flex-1")}
                    >
                      {to > from && (
                        <div
                          className={cn(
                            "absolute inset-x-0",
                            COLORS[position],
                            // The end with the value is round, the one on the axis is not.
                            from < 0 ? "rounded-b-sm" : "rounded-t-sm",
                            stacked && "border-t-2 border-card",
                          )}
                          style={{ bottom: `${place(from)}%`, height: `${place(to) - place(from)}%` }}
                        />
                      )}
                    </div>
                  ))}
                  <div
                    className={cn(
                      "pointer-events-none absolute top-0 z-10 hidden flex-col gap-1 rounded-lg border bg-popover p-2 whitespace-nowrap text-popover-foreground shadow-md group-hover:flex",
                      // Opens towards the middle, so it never leaves the chart.
                      index < categories.length / 2 ? "left-1/2" : "right-1/2",
                    )}
                  >
                    <span className="font-semibold">{full}</span>
                    {series.map(({ label, values }, position) => (
                      <span key={label} className="flex items-center gap-1.5">
                        <span aria-hidden className={cn("size-2 rounded-xs", COLORS[position])} />
                        {label}: {values[index] == null ? "—" : format(values[index])}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="flex text-[0.6875rem] md:text-xs">
            {categories.map(({ short, full }) => (
              <span key={full} className={cn("min-w-0 flex-1 text-center", categories.length > 6 && "max-md:even:invisible")}>
                {short}
              </span>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}
