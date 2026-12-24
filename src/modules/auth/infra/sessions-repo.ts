import { eq } from "drizzle-orm";
import type { Db } from "../../../shared/db/client";
import { sessions } from "../../../shared/db/schema";

export type SessionRow = typeof sessions.$inferSelect;

export function insertSession(db: Db, row: SessionRow): void {
  db.insert(sessions).values(row).run();
}

export function findSessionByTokenHash(db: Db, tokenHash: string): SessionRow | undefined {
  return db.select().from(sessions).where(eq(sessions.tokenHash, tokenHash)).get();
}

export function touchSession(db: Db, id: string, lastActiveAt: string): void {
  db.update(sessions).set({ lastActiveAt }).where(eq(sessions.id, id)).run();
}

export function deleteSession(db: Db, id: string): void {
  db.delete(sessions).where(eq(sessions.id, id)).run();
}

export function deleteSessionsOfAccount(db: Db, accountId: string): void {
  db.delete(sessions).where(eq(sessions.accountId, accountId)).run();
}
