// Round marks of a chart axis that cover every value and always include zero.
export function axisTicks(values: readonly number[]): number[] {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  if (low === high) return [0, 1];

  const rough = (high - low) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  // Everything is counted in whole units, so a step is never a fraction.
  const step = Math.max(1, [1, 2, 5, 10].find((factor) => factor * power >= rough)! * power);
  const first = Math.floor(low / step);
  const last = Math.ceil(high / step);
  return Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step);
}
