const NBSP = "\u00a0";

/**
 * Display only: integer kopecks → «1 234,56 ₴». Integer arithmetic, no floats, no business rules.
 * Thousands are separated and the currency sign is attached with no-break spaces so an amount never wraps.
 */
export function formatKop(kop: number): string {
  const sign = kop < 0 ? "−" : "";
  const abs = Math.abs(kop);
  const whole = String(Math.trunc(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  const cents = String(abs % 100).padStart(2, "0");
  return `${sign}${whole},${cents}${NBSP}₴`;
}

/** Display only: `2026-12-01` → `01.12.2026`; a value that is not an ISO date is returned unchanged. */
export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
}

/** Today in Kyiv as `YYYY-MM-DD`, the default purchase date of a form. */
export function todayKyiv(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Kopecks as the text of a money field (`150,00`), the inverse of what the domain parses. */
export function kopToInput(kop: number): string {
  return `${Math.trunc(kop / 100)},${String(kop % 100).padStart(2, "0")}`;
}

/** Display only: tenths of a gram → «120,0 г». */
export function formatWeightDg(dg: number): string {
  return `${Math.trunc(dg / 10)},${dg % 10}\u00a0г`;
}
