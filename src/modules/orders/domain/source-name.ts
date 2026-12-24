import { AppError, validationError } from "../../../shared/errors";

/**
 * Order sources follow the same naming rules as the inventory catalogs. `orders` may not import
 * `inventory` rules (ADR-0009), hence this small copy: trimmed, non-empty, unique among active records.
 */
export function validateSourceName(
  raw: string,
  activeRecords: readonly { id: string; name: string }[],
  selfId?: string,
): string {
  const name = raw.trim();
  if (name === "" || activeRecords.some((r) => r.id !== selfId && r.name === name)) {
    throw validationError("name", "Назва має бути непорожньою та унікальною");
  }
  return name;
}

/** A source used by orders can only be archived. */
export function canDeleteSource(input: { usedCount: number }): void {
  if (input.usedCount > 0) {
    throw new AppError("catalog.in_use", "Запис уже використаний: його можна лише архівувати, а не видалити");
  }
}
