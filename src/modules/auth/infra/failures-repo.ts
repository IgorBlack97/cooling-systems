import { and, asc, eq, gte, lt, lte } from "drizzle-orm";
import type { Db } from "../../../shared/db/client";
import { loginFailures, loginLocks } from "../../../shared/db/schema";

/** A booked attempt: `settled` is 0 until the password check says it failed (see `settleFailure`). */
export function insertFailure(db: Db, row: { id: string; login: string; failedAt: string; settled?: 0 | 1 }): void {
  db.insert(loginFailures).values(row).run();
}

/** The password check said the attempt failed: from now on it counts towards the block. */
export function settleFailure(db: Db, id: string): void {
  db.update(loginFailures).set({ settled: 1 }).where(eq(loginFailures.id, id)).run();
}

/** How many attempts of one login have failed since `sinceIso`; attempts still being checked are not counted. */
export function settledFailureCount(db: Db, login: string, sinceIso: string): number {
  return db
    .select({ id: loginFailures.id })
    .from(loginFailures)
    .where(and(eq(loginFailures.login, login), gte(loginFailures.failedAt, sinceIso), eq(loginFailures.settled, 1)))
    .all().length;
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

export function deleteFailure(db: Db, id: string): void {
  db.delete(loginFailures).where(eq(loginFailures.id, id)).run();
}

export function deleteFailuresOf(db: Db, login: string): void {
  db.delete(loginFailures).where(eq(loginFailures.login, login)).run();
}

/** The end of the block of a login, if there is one. */
export function findLockedUntil(db: Db, login: string): string | undefined {
  return db.select({ blockedUntil: loginLocks.blockedUntil }).from(loginLocks).where(eq(loginLocks.login, login)).get()?.blockedUntil;
}

export function upsertLock(db: Db, login: string, blockedUntil: string): void {
  db.insert(loginLocks).values({ login, blockedUntil }).onConflictDoUpdate({ target: loginLocks.login, set: { blockedUntil } }).run();
}

export function deleteLock(db: Db, login: string): void {
  db.delete(loginLocks).where(eq(loginLocks.login, login)).run();
}

/** Blocks that have run out, of any login (also of unknown ones that nobody will ever sign in with). */
export function deleteLocksUntil(db: Db, nowIso: string): void {
  db.delete(loginLocks).where(lte(loginLocks.blockedUntil, nowIso)).run();
}
