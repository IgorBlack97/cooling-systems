import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthService } from "../src/modules/auth/app/service";
import { AppError } from "../src/shared/errors";
import { makeTestDb, type TestDb } from "./helpers/test-db";

// Lets a test hold a login between the password check and the session (the window of review R6).
const hold = vi.hoisted(() => ({ gate: null as Promise<void> | null }));
vi.mock("../src/modules/auth/app/password", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/modules/auth/app/password")>();
  return {
    ...real,
    verifyPassword: async (...args: Parameters<typeof real.verifyPassword>) => {
      const ok = await real.verifyPassword(...args);
      if (hold.gate) await hold.gate;
      return ok;
    },
  };
});

const MIN = 60_000;
const DAY = 24 * 60 * MIN;

describe("auth", () => {
  let t: TestDb;
  let clock: number;
  const auth = () => createAuthService({ db: t.db, now: () => new Date(clock) });

  beforeEach(async () => {
    t = makeTestDb();
    clock = Date.parse("2026-12-24T10:00:00.000Z");
    const svc = auth();
    await svc.createAccount({ login: "Owner", password: "owner-password" });
    await svc.createAccount({ login: "father", password: "father-password" });
  });
  afterEach(() => t.cleanup());

  const errorOf = async (p: Promise<unknown>): Promise<AppError> => {
    try {
      await p;
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      return e as AppError;
    }
    throw new Error("expected an AppError");
  };
  const failures = (login: string) =>
    (t.db.$client.prepare("SELECT count(*) AS n FROM login_failures WHERE login = ?").get(login) as { n: number }).n;

  describe("AC-01 login", () => {
    it("returns a session token for the right credentials, case-insensitive on the login", async () => {
      const { token } = await auth().login({ login: " OWNER ", password: "owner-password" });
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/); // 32 random bytes, base64url
      expect(await auth().getSession(token)).toEqual({ accountId: expect.any(String) });
    });

    it("keeps only the SHA-256 of the token and a scrypt hash of the password", async () => {
      const { token } = await auth().login({ login: "owner", password: "owner-password" });
      const dump = JSON.stringify([
        t.db.$client.prepare("SELECT * FROM sessions").all(),
        t.db.$client.prepare("SELECT * FROM accounts").all(),
      ]);
      expect(dump).not.toContain(token);
      expect(dump).not.toContain("owner-password");
      expect(dump).toContain("scrypt$");
    });
  });

  describe("AC-02 outsiders", () => {
    it("gives no session for a missing, random or empty token", async () => {
      expect(await auth().getSession("")).toBeNull();
      expect(await auth().getSession("nope")).toBeNull();
      expect(await auth().getSession(undefined)).toBeNull();
    });

    it("answers a wrong password and an unknown login identically", async () => {
      const wrong = await errorOf(auth().login({ login: "owner", password: "bad-password" }));
      const unknown = await errorOf(auth().login({ login: "ghost", password: "bad-password" }));
      expect(unknown.code).toBe("auth.invalid_credentials");
      expect(wrong.code).toBe(unknown.code);
      expect(wrong.message).toBe(unknown.message);
    });

    it("spends hashing time on an unknown login too (dummy hash check)", async () => {
      const started = performance.now();
      await errorOf(auth().login({ login: "ghost", password: "bad-password" }));
      expect(performance.now() - started).toBeGreaterThan(5);
    });

    it("records the failure of an unknown login without an account row", async () => {
      await errorOf(auth().login({ login: "ghost", password: "x" }));
      expect(failures("ghost")).toBe(1);
    });

    it("expires a session after 30 days without activity", async () => {
      const { token } = await auth().login({ login: "owner", password: "owner-password" });
      clock += 30 * DAY + MIN;
      expect(await auth().getSession(token)).toBeNull();
    });

    it("extends the session with activity", async () => {
      const { token } = await auth().login({ login: "owner", password: "owner-password" });
      clock += 20 * DAY;
      expect(await auth().getSession(token)).not.toBeNull();
      clock += 20 * DAY;
      expect(await auth().getSession(token)).not.toBeNull();
    });

    it("logout revokes the session", async () => {
      const { token } = await auth().login({ login: "owner", password: "owner-password" });
      await auth().logout(token);
      expect(await auth().getSession(token)).toBeNull();
    });
  });

  describe("AC-03 lockout", () => {
    const fail = (login = "owner", n = 1) => Promise.all(Array.from({ length: n }, () => auth().login({ login, password: "bad-password" }).catch((e) => e)));

    it("is not locked after nine failures", async () => {
      await fail("owner", 9);
      const { token } = await auth().login({ login: "owner", password: "owner-password" });
      expect(token).toBeTruthy();
    });

    it("locks right after the tenth failure, even for the correct password", async () => {
      await fail("owner", 10);
      const err = await errorOf(auth().login({ login: "owner", password: "owner-password" }));
      expect(err.code).toBe("auth.locked");
      expect(err.message).toContain("15");
    });

    it("answers the same lock for an unknown login", async () => {
      await fail("ghost", 10);
      const err = await errorOf(auth().login({ login: "ghost", password: "x" }));
      expect(err.code).toBe("auth.locked");
    });

    it("does not lock another account", async () => {
      await fail("owner", 10);
      const { token } = await auth().login({ login: "father", password: "father-password" });
      expect(token).toBeTruthy();
    });

    it("unlocks once the failures leave the 15-minute window", async () => {
      await fail("owner", 10);
      clock += 15 * MIN + 1000;
      const { token } = await auth().login({ login: "owner", password: "owner-password" });
      expect(token).toBeTruthy();
    });

    it("keeps the lock while the tenth-latest failure is still inside the window", async () => {
      await fail("owner", 10);
      clock += 14 * MIN;
      expect((await errorOf(auth().login({ login: "owner", password: "owner-password" }))).code).toBe("auth.locked");
    });

    it("review G4: blocks for 15 minutes counted from the tenth failure, not from the oldest one", async () => {
      await fail("owner", 9);
      clock += 14.5 * MIN;
      await fail("owner", 1); // the tenth failure; the first nine have left the window 30 seconds later
      clock += 1 * MIN;
      expect((await errorOf(auth().login({ login: "owner", password: "owner-password" }))).code).toBe("auth.locked");
      clock += 13.4 * MIN; // 14.4 minutes after the tenth failure
      expect((await errorOf(auth().login({ login: "owner", password: "owner-password" }))).code).toBe("auth.locked");
      clock += 0.7 * MIN; // 15.1 minutes after the tenth failure
      expect((await auth().login({ login: "owner", password: "owner-password" })).token).toBeTruthy();
    });

    it("review G4: parallel attempts cannot get past the limit, and the correct password among them stays locked out", async () => {
      const wrong = Array.from({ length: 60 }, () => auth().login({ login: "owner", password: "bad-password" }).then(() => "ok", (e) => (e as AppError).code));
      const right = auth().login({ login: "owner", password: "owner-password" }).then(() => "ok", (e) => (e as AppError).code);
      const results = await Promise.all([...wrong, right]);
      expect(results.filter((r) => r === "auth.invalid_credentials").length).toBeLessThanOrEqual(10);
      expect(results.filter((r) => r === "auth.locked").length).toBeGreaterThanOrEqual(51);
      expect(results.at(-1)).toBe("auth.locked");
    });

    it("review R6: nine wrong attempts and one correct one in parallel do not lock the login", async () => {
      const wrong = Array.from({ length: 9 }, () => auth().login({ login: "owner", password: "bad-password" }).then(() => "ok", (e) => (e as AppError).code));
      const right = auth().login({ login: "owner", password: "owner-password" }).then(() => "ok", (e) => (e as AppError).code);
      const results = await Promise.all([...wrong, right]);
      expect(results.at(-1)).toBe("ok");
      expect(results.filter((r) => r === "auth.invalid_credentials")).toHaveLength(9);
      expect((t.db.$client.prepare("SELECT count(*) AS n FROM login_locks").get() as { n: number }).n).toBe(0);
      expect((await auth().login({ login: "owner", password: "owner-password" })).token).toBeTruthy();
    });

    it("review R6: ten wrong attempts that finish in parallel still lock it", async () => {
      const wrong = Array.from({ length: 10 }, () => auth().login({ login: "owner", password: "bad-password" }).then(() => "ok", (e) => (e as AppError).code));
      await Promise.all(wrong);
      expect((await errorOf(auth().login({ login: "owner", password: "owner-password" }))).code).toBe("auth.locked");
    });

    it("review R6: expired blocks, also of logins nobody owns, are removed by a later attempt", async () => {
      await fail("ghost", 10);
      await fail("owner", 10);
      expect((t.db.$client.prepare("SELECT count(*) AS n FROM login_locks").get() as { n: number }).n).toBe(2);
      clock += 16 * MIN;
      await auth().login({ login: "father", password: "father-password" });
      expect((t.db.$client.prepare("SELECT count(*) AS n FROM login_locks").get() as { n: number }).n).toBe(0);
    });

    it("does not count failures spread out beyond the window", async () => {
      for (let i = 0; i < 12; i++) {
        await fail("owner", 1);
        clock += 2 * MIN; // 12 failures, but never more than 8 inside 15 minutes
      }
      const { token } = await auth().login({ login: "owner", password: "owner-password" });
      expect(token).toBeTruthy();
    });

    it("prunes failure rows older than the window", async () => {
      await fail("owner", 3);
      clock += 16 * MIN;
      await fail("father", 1);
      expect(failures("owner")).toBe(0);
    });
  });

  describe("AC-04 equal rights", () => {
    it("gives both accounts a session with no role attached", async () => {
      const a = await auth().login({ login: "owner", password: "owner-password" });
      const b = await auth().login({ login: "father", password: "father-password" });
      const sa = await auth().getSession(a.token);
      const sb = await auth().getSession(b.token);
      expect(Object.keys(sa!)).toEqual(["accountId"]);
      expect(Object.keys(sb!)).toEqual(["accountId"]);
      expect(sa!.accountId).not.toBe(sb!.accountId);
    });
  });

  describe("accounts", () => {
    it("rejects a duplicate login and blank input", async () => {
      expect((await errorOf(auth().createAccount({ login: " OWNER", password: "another-password" }))).code).toBe("validation.login");
      expect((await errorOf(auth().createAccount({ login: "  ", password: "another-password" }))).code).toBe("validation.login");
      expect((await errorOf(auth().createAccount({ login: "third", password: "short" }))).code).toBe("validation.password");
    });

    it("review G10: a third account is refused, the system has exactly two", async () => {
      expect((await errorOf(auth().createAccount({ login: "third", password: "third-password" }))).code).toBe("auth.account_limit");
    });

    it("review G10: «Вийти» revokes every session of the account, not only the one it was pressed in", async () => {
      const laptop = await auth().login({ login: "owner", password: "owner-password" });
      const phone = await auth().login({ login: "owner", password: "owner-password" });
      const other = await auth().login({ login: "father", password: "father-password" });
      await auth().logout(laptop.token);
      expect(await auth().getSession(laptop.token)).toBeNull();
      expect(await auth().getSession(phone.token)).toBeNull();
      expect(await auth().getSession(other.token)).not.toBeNull();
    });

    it("review G10: the owner sets a new password by login (the command line), old sessions end and the old password stops working", async () => {
      const old = await auth().login({ login: "owner", password: "owner-password" });
      await auth().setPasswordByLogin(" OWNER ", "a-brand-new-password");
      expect(await auth().getSession(old.token)).toBeNull();
      expect((await errorOf(auth().login({ login: "owner", password: "owner-password" }))).code).toBe("auth.invalid_credentials");
      expect((await auth().login({ login: "owner", password: "a-brand-new-password" })).token).toBeTruthy();
      expect((await errorOf(auth().setPasswordByLogin("ghost", "a-brand-new-password"))).code).toBe("validation.login");
      expect((await errorOf(auth().setPasswordByLogin("owner", "short"))).code).toBe("validation.password");
    });

    it("review R6: a login that checked the old password does not get a session when the password was changed meanwhile", async () => {
      let release: () => void = () => {};
      hold.gate = new Promise<void>((resolve) => (release = resolve));
      try {
        const slow = auth().login({ login: "owner", password: "owner-password" }).then(() => "session", (e) => (e as AppError).code);
        await auth().setPasswordByLogin("owner", "a-brand-new-password");
        release();
        expect(await slow).toBe("auth.invalid_credentials");
      } finally {
        hold.gate = null;
      }
      expect((t.db.$client.prepare("SELECT count(*) AS n FROM sessions").get() as { n: number }).n).toBe(0);
      expect((await auth().login({ login: "owner", password: "a-brand-new-password" })).token).toBeTruthy();
    });

    it("changing the password revokes every session of that account only", async () => {
      const a1 = await auth().login({ login: "owner", password: "owner-password" });
      const a2 = await auth().login({ login: "owner", password: "owner-password" });
      const f = await auth().login({ login: "father", password: "father-password" });
      const { accountId } = (await auth().getSession(a1.token))!;
      await auth().changePassword(accountId, "brand-new-password");
      expect(await auth().getSession(a1.token)).toBeNull();
      expect(await auth().getSession(a2.token)).toBeNull();
      expect(await auth().getSession(f.token)).not.toBeNull();
      expect((await errorOf(auth().login({ login: "owner", password: "owner-password" }))).code).toBe("auth.invalid_credentials");
      expect((await auth().login({ login: "owner", password: "brand-new-password" })).token).toBeTruthy();
    });

    it("rejects a weak new password", async () => {
      const { token } = await auth().login({ login: "owner", password: "owner-password" });
      const { accountId } = (await auth().getSession(token))!;
      expect((await errorOf(auth().changePassword(accountId, "short"))).code).toBe("validation.password");
    });
  });
});
