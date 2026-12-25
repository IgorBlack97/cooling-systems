import { cn } from "@/shared/lib/utils";
import { ORDER_TONES, type OrderTone } from "../domain/tone";

const TONES: Record<OrderTone, { label: string; dot: string; row: string }> = {
  waiting: {
    label: "В роботі",
    dot: "bg-tone-waiting-strong",
    row: "border-l-tone-waiting-strong bg-tone-waiting hover:bg-tone-waiting/75",
  },
  done: {
    label: "Виконане",
    dot: "bg-tone-done-strong",
    row: "border-l-tone-done-strong bg-tone-done hover:bg-tone-done/75",
  },
  paid: {
    label: "Виконане й виплачене",
    dot: "bg-tone-paid-strong",
    row: "border-l-tone-paid-strong bg-tone-paid hover:bg-tone-paid/75",
  },
};

export function toneClass(tone: OrderTone | null): string {
  // Important: the table removes every border of its last row.
  return cn("border-l-4!", tone ? TONES[tone].row : "border-l-border bg-card");
}

export function ToneLegend() {
  return (
    <ul aria-label="Кольори замовлень" className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
      {ORDER_TONES.map((tone) => (
        <li key={tone} className="flex items-center gap-1.5">
          <span aria-hidden className={cn("size-3 rounded-full", TONES[tone].dot)} />
          {TONES[tone].label}
        </li>
      ))}
    </ul>
  );
}
