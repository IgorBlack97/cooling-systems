import { createHash, randomBytes } from "node:crypto";
import type { Db } from "../../../shared/db/client";
import { AppError, validationError } from "../../../shared/errors";
import { uuidv7 } from "../../../shared/ids";
import { countAccounts, findAccountByLogin, insertAccount, updatePasswordHash } from "../infra/accounts-repo";
import { runInTransaction, uowDb } from "../../../shared/db/unit-of-work";
import {
  deleteFailure,
  deleteFailuresBefore,
  deleteFailuresOf,
  deleteLocksUntil,
  failuresSince,
  findLockedUntil,
  insertFailure,
  settledFailureCount,
  settleFailure,
  upsertLock,
} from "../infra/failures-repo";
import {
  deleteSession,
  deleteSessionsOfAccount,
  findSessionByTokenHash,
  insertSession,
  touchSession,
} from "../infra/sessions-repo";
import { hashPassword, verifyPassword } from "./password";

export const LOCKOUT_FAILURES = 10;
export const LOCKOUT_WINDOW_MS = 15 * 60_000;
/** Session lifetime counted from the last activity; change it here. */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60_000;
/** The system has exactly two accounts, the owner's and the father's (AC-04, ADR-0003). */
export const ACCOUNT_LIMIT = 2;
const MIN_PASSWORD_LENGTH = 8;

const normalizeLogin = (login: string) => login.trim().toLowerCase();
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** `accountLimit` is for test setups that need extra accounts (the lockout checks of the end-to-end run); the product keeps two. */
export type AuthDeps = { db: Db; now?: () => Date; accountLimit?: number };

// Verified for unknown logins so that they cost the same time as a wrong password.
// One per process: `auth()` builds a service per call, the hash must not be recomputed each time.
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword(randomBytes(16).toString("hex")));

export function createAuthService({ db, now = () => new Date(), accountLimit = ACCOUNT_LIMIT }: AuthDeps) {
  function assertPassword(password: string): void {
    if (password.length < MIN_PASSWORD_LENGTH) {
      throw validationError("password", `Пароль має містити щонайменше ${MIN_PASSWORD_LENGTH} символів`);
    }
  }

  return {
    async createAccount(input: { login: string; password: string }): Promise<{ accountId: string }> {
      const login = normalizeLogin(input.login);
      if (login === "") throw validationError("login", "Вкажіть логін");
      assertPassword(input.password);
      if (findAccountByLogin(db, login)) throw validationError("login", "Такий логін уже існує");
      if (countAccounts(db) >= accountLimit) {
        throw new AppError("auth.account_limit", `У системі лише ${accountLimit} акаунти: третій створити не можна`);
      }
      const passwordHash = await hashPassword(input.password);
      const stamp = now().toISOString();
      const id = uuidv7();
      insertAccount(db, { id, login, passwordHash, createdAt: stamp, updatedAt: stamp });
      return { accountId: id };
    },

    async login(input: { login: string; password: string }): Promise<{ token: string }> {
      const login = normalizeLogin(input.login);
      const at = now();
      const stamp = at.toISOString();
      const windowStart = new Date(at.getTime() - LOCKOUT_WINDOW_MS).toISOString();
      const attemptId = uuidv7();

      // The attempt is booked in one synchronous transaction before the slow password check, so parallel requests
      // cannot all see an empty counter: at most LOCKOUT_FAILURES attempts per window ever reach the check (AC-03).
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        deleteFailuresBefore(tx, windowStart);
        deleteLocksUntil(tx, stamp); // runs out blocks of every login, also of unknown ones nobody signs in with
        const lockedUntil = findLockedUntil(tx, login);
        if (lockedUntil !== undefined || failuresSince(tx, login, windowStart).length >= LOCKOUT_FAILURES) {
          throw new AppError("auth.locked", "Вхід заблоковано на 15 хвилин. Спробуйте пізніше");
        }
        insertFailure(tx, { id: attemptId, login, failedAt: stamp, settled: 0 });
      });

      const account = findAccountByLogin(db, login);
      const dummy = await getDummyHash(); // awaited for known logins as well: same work either way
      const ok = await verifyPassword(input.password, account ? account.passwordHash : dummy);
      if (!account || !ok) {
        // The tenth failure blocks the login for 15 minutes counted from itself, whatever the spread of the failures.
        // Only attempts that have really failed count here: one still being checked may yet be the right password.
        runInTransaction(db, (uow) => {
          const tx = uowDb(uow);
          settleFailure(tx, attemptId);
          if (settledFailureCount(tx, login, windowStart) >= LOCKOUT_FAILURES) {
            upsertLock(tx, login, new Date(at.getTime() + LOCKOUT_WINDOW_MS).toISOString());
            deleteFailuresOf(tx, login);
          }
        });
        throw new AppError("auth.invalid_credentials", "Невірний логін або пароль");
      }

      const token = randomBytes(32).toString("base64url");
      runInTransaction(db, (uow) => {
        const tx = uowDb(uow);
        // The password was checked against the hash read before the slow check; if the owner changed it meanwhile,
        // this login must not start a session that outlives the change (ADR-0003).
        if (findAccountByLogin(tx, login)?.passwordHash !== account.passwordHash) {
          throw new AppError("auth.invalid_credentials", "Невірний логін або пароль");
        }
        deleteFailure(tx, attemptId);
        insertSession(tx, {
          id: uuidv7(),
          accountId: account.id,
          tokenHash: sha256(token),
          lastActiveAt: stamp,
          createdAt: stamp,
        });
      });
      return { token };
    },

    async getSession(token: string | null | undefined): Promise<{ accountId: string } | null> {
      if (!token) return null;
      const session = findSessionByTokenHash(db, sha256(token));
      if (!session) return null;
      const at = now();
      if (at.getTime() - Date.parse(session.lastActiveAt) > SESSION_TTL_MS) {
        deleteSession(db, session.id);
        return null;
      }
      touchSession(db, session.id, at.toISOString());
      return { accountId: session.accountId };
    },

    async logout(token: string | null | undefined): Promise<void> {
      if (!token) return;
      const session = findSessionByTokenHash(db, sha256(token));
      // «Вийти» ends every session of the account: one left on a lost phone must not outlive it (data-model, ADR-0003).
      if (session) deleteSessionsOfAccount(db, session.accountId);
    },

    /** The owner's command line: a new password by login; every session of that account ends. */
    async setPasswordByLogin(login: string, newPassword: string): Promise<void> {
      const account = findAccountByLogin(db, normalizeLogin(login));
      if (!account) throw validationError("login", "Такого логіна немає");
      assertPassword(newPassword);
      const passwordHash = await hashPassword(newPassword);
      updatePasswordHash(db, account.id, passwordHash, now().toISOString());
      deleteSessionsOfAccount(db, account.id);
    },

    async changePassword(accountId: string, newPassword: string): Promise<void> {
      assertPassword(newPassword);
      const passwordHash = await hashPassword(newPassword);
      updatePasswordHash(db, accountId, passwordHash, now().toISOString());
      deleteSessionsOfAccount(db, accountId);
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
