import { AppError, validationError } from "../../../shared/errors";

/** Trims the edges; case is kept because the unique index compares exactly (TBD-6). */
export function normalizeName(raw: string): string {
  return raw.trim();
}

/**
 * Returns the normalized name or throws `validation.name`.
 * `activeRecords` are the non-archived records of the same catalog; `selfId` is the record being renamed.
 */
export function validateName(
  raw: string,
  activeRecords: readonly { id: string; name: string }[],
  selfId?: string,
): string {
  const name = normalizeName(raw);
  if (name === "" || activeRecords.some((r) => r.id !== selfId && r.name === name)) {
    throw validationError("name", "Назва має бути непорожньою та унікальною");
  }
  return name;
}

/** Empty input means "no threshold" (null); otherwise an integer ≥ 0. */
export function validateThreshold(raw: string | number | null | undefined): number | null {
  const invalid = () => validationError("threshold", "Поріг має бути цілим числом не меншим за нуль");
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") {
    if (!Number.isInteger(raw) || raw < 0) throw invalid();
    return raw;
  }
  const text = raw.trim();
  if (text === "") return null;
  if (!/^\d+$/.test(text)) throw invalid();
  return Number(text);
}

export function canArchiveComponent(input: { remaining: number; inActivePresets: number }): void {
  if (input.remaining > 0 || input.inActivePresets > 0) {
    throw new AppError(
      "catalog.archive_blocked",
      "Спершу залишок компонента має бути нульовим, а сам компонент прибраний з усіх неархівованих пресетів",
    );
  }
}

/** A record already used in orders or batches can only be archived, never deleted. */
export function canDelete(input: { usedCount: number }): void {
  if (input.usedCount > 0) {
    throw new AppError("catalog.in_use", "Запис уже використаний: його можна лише архівувати, а не видалити");
  }
}
