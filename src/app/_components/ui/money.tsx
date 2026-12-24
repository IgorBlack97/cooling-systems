import { formatKop } from "../../_lib/format";

/** An amount from integer kopecks in hryvnias («1 234,56 ₴»); a negative amount is highlighted, never wrapped. */
export function Money({ kop, className = "" }: { kop: number; className?: string }) {
  const negative = kop < 0;
  return (
    <span data-negative={negative || undefined} className={`whitespace-nowrap tabular-nums ${negative ? "text-danger-700" : ""} ${className}`}>
      {formatKop(kop)}
    </span>
  );
}
