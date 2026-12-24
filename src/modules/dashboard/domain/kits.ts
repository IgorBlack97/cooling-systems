export type KitNeed = { componentId: string; quantity: number };
export type KitResult = {
  kits: number;
  limitingComponent: { componentId: string; name: string } | null;
};

/**
 * How many whole kits a preset can still be assembled from: the minimum of `floor(remaining / need)`
 * over its components (AC-35). The limiting component is the one that gives that minimum, the first
 * one of the preset on a tie, and it is named even when no kit can be built.
 */
export function computeKits(
  need: readonly KitNeed[],
  remaining: ReadonlyMap<string, number>,
  names: Readonly<Record<string, string>>,
): KitResult {
  let result: KitResult = { kits: 0, limitingComponent: null };
  let best = Infinity;
  for (const line of need) {
    const possible = Math.floor((remaining.get(line.componentId) ?? 0) / line.quantity);
    if (possible < best) {
      best = possible;
      result = {
        kits: possible,
        limitingComponent: { componentId: line.componentId, name: names[line.componentId] ?? line.componentId },
      };
    }
  }
  return result;
}
