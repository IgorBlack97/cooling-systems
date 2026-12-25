import { count, eq } from "drizzle-orm";
import type { Db } from "../../../shared/db/client";
import { accounts } from "../../../shared/db/schema";

export type AccountRow = typeof accounts.$inferSelect;

export function findAccountByLogin(db: Db, login: string): AccountRow | undefined {
  return db.select().from(accounts).where(eq(accounts.login, login)).get();
}

export function insertAccount(db: Db, row: AccountRow): void {
  db.insert(accounts).values(row).run();
}

export function updatePasswordHash(db: Db, id: string, passwordHash: string, updatedAt: string): void {
  db.update(accounts).set({ passwordHash, updatedAt }).where(eq(accounts.id, id)).run();
}

export function countAccounts(db: Db): number {
  return db.select({ n: count() }).from(accounts).get()?.n ?? 0;
}
