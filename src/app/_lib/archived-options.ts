/**
 * The records a form may offer: the active ones, plus the archived ones the edited record already points to (marked),
 * so a pick that the server would refuse is never offered while an unchanged reference still shows (AC-64, AC-67).
 */
export function activeOrCurrent<T extends { id: string; name: string; archivedAt: string | null }>(
  records: readonly T[],
  currentIds: readonly string[],
): { id: string; name: string }[] {
  return records
    .filter((r) => r.archivedAt === null || currentIds.includes(r.id))
    .map((r) => ({ id: r.id, name: r.archivedAt === null ? r.name : `${r.name} (в архіві)` }));
}
