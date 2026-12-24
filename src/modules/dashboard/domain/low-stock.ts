export type LowStockInput = {
  componentId: string;
  name: string;
  remaining: number;
  lowStockThreshold: number | null;
};
export type LowStockItem = { componentId: string; name: string; remaining: number; threshold: number };

/** Low when the remainder does not exceed the threshold, equality included (AC-66); no threshold, never low (AC-36). */
export function isLowStock(remaining: number, threshold: number | null): boolean {
  return threshold !== null && remaining <= threshold;
}

export function selectLowStock(rows: readonly LowStockInput[]): LowStockItem[] {
  return rows.flatMap((r) =>
    r.lowStockThreshold !== null && isLowStock(r.remaining, r.lowStockThreshold)
      ? [{ componentId: r.componentId, name: r.name, remaining: r.remaining, threshold: r.lowStockThreshold }]
      : [],
  );
}
