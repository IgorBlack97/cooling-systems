import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const accounts = sqliteTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    login: text("login").notNull(),
    passwordHash: text("password_hash").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("accounts_login_unique").on(t.login)],
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    lastActiveAt: text("last_active_at").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("sessions_token_hash_unique").on(t.tokenHash), index("idx_sessions_account_id").on(t.accountId)],
);

// `login` has no FK on purpose: failures are counted for unknown logins too (AC-03).
export const loginFailures = sqliteTable(
  "login_failures",
  {
    id: text("id").primaryKey(),
    login: text("login").notNull(),
    failedAt: text("failed_at").notNull(),
    /** 0 while the attempt is still being checked (it is booked first, AC-03), 1 once it has failed: only failed attempts set the block. */
    settled: integer("settled").notNull().default(1),
  },
  (t) => [index("idx_login_failures_login_failed_at").on(t.login, t.failedAt)],
);

// The block of a login, set by the tenth failure and valid for 15 minutes from it (AC-03).
// `login` has no FK for the same reason as in `login_failures`.
export const loginLocks = sqliteTable("login_locks", {
  login: text("login").primaryKey(),
  blockedUntil: text("blocked_until").notNull(),
});
