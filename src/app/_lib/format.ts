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
