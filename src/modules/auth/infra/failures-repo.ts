import { and, asc, eq, gte, lt } from "drizzle-orm";
import type { Db } from "../../../shared/db/client";
import { loginFailures } from "../../../shared/db/schema";

export function insertFailure(db: Db, row: { id: string; login: string; failedAt: string }): void {
  db.insert(loginFailures).values(row).run();
}

/** Failure timestamps of one login since `sinceIso`, oldest first. */
export function failuresSince(db: Db, login: string, sinceIso: string): string[] {
  return db
    .select({ failedAt: loginFailures.failedAt })
    .from(loginFailures)
    .where(and(eq(loginFailures.login, login), gte(loginFailures.failedAt, sinceIso)))
    .orderBy(asc(loginFailures.failedAt))
    .all()
    .map((r) => r.failedAt);
}

export function deleteFailuresBefore(db: Db, beforeIso: string): void {
  db.delete(loginFailures).where(lt(loginFailures.failedAt, beforeIso)).run();
}
