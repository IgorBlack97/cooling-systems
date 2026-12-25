import { cn } from "@/shared/lib/utils";

// The colours of the owner's spreadsheet: yellow is open, green is finished, blue is finished and paid,
// red is cancelled.
// Purple is added for what is on its way.
export type Tone = "waiting" | "shipped" | "done" | "paid" | "cancelled";

const TONES: Record<Tone, { dot: string; surface: string; hover: string }> = {
  waiting: {
    dot: "bg-tone-waiting-strong",
    surface: "border-l-tone-waiting-strong bg-tone-waiting",
    hover: "hover:bg-tone-waiting-hover",
  },
  shipped: {
    dot: "bg-tone-shipped-strong",
    surface: "border-l-tone-shipped-strong bg-tone-shipped",
    hover: "hover:bg-tone-shipped-hover",
  },
  done: {
    dot: "bg-tone-done-strong",
    surface: "border-l-tone-done-strong bg-tone-done",
    hover: "hover:bg-tone-done-hover",
  },
  paid: {
    dot: "bg-tone-paid-strong",
    surface: "border-l-tone-paid-strong bg-tone-paid",
    hover: "hover:bg-tone-paid-hover",
  },
  cancelled: {
    dot: "bg-tone-cancelled-strong",
    surface: "border-l-tone-cancelled-strong bg-tone-cancelled",
    hover: "hover:bg-tone-cancelled-hover",
  },
};

export function toneClass(tone: Tone | null, { hover = false } = {}): string {
  return cn(
    // Important: the table removes every border of its last row.
    "border-l-4!",
    tone ? TONES[tone].surface : "border-l-border bg-card",
    hover && (tone ? TONES[tone].hover : "hover:bg-muted"),
  );
}

export function ToneDot({ tone }: { tone: Tone }) {
  return <span aria-hidden className={cn("size-3 shrink-0 rounded-full", TONES[tone].dot)} />;
}

export function ToneLegend({ label, items }: { label: string; items: { tone: Tone; label: string }[] }) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
      {items.map((item) => (
        <li key={item.tone} className="flex items-center gap-1.5">
          <ToneDot tone={item.tone} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
