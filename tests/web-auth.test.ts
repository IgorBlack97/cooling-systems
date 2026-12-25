import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthService } from "../src/modules/auth/app/service";
import { makeTestDb, type TestDb } from "./helpers/test-db";

const jar = new Map<string, { value: string; options?: Record<string, unknown> }>();
// What a browser would receive when the cookie is expired: a `Set-Cookie` that must carry the same attributes.
const expired: { name: string; options?: Record<string, unknown> }[] = [];
const holder: { db?: TestDb["db"] } = {};

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)!.value } : undefined),
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      if (options?.maxAge === 0) {
        jar.delete(name);
        expired.push({ name, options });
      } else jar.set(name, { value, options });
    },
    delete: (name: string) => void jar.delete(name),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT:${to}`);
  },
}));
vi.mock("../src/shared/db/instance", () => ({ getDb: () => holder.db }));

const COOKIE = "__Host-session";
const redirectOf = async (fn: () => Promise<unknown>) => {
  try {
    await fn();
  } catch (e) {
    const m = /^NEXT_REDIRECT:(.*)$/.exec((e as Error).message);
    if (m) return m[1];
    throw e;
  }
  return null;
};

describe("web session and login", () => {
  let t: TestDb;
  beforeEach(async () => {
    t = makeTestDb();
    holder.db = t.db;
    jar.clear();
    expired.length = 0;
    await createAuthService({ db: t.db }).createAccount({ login: "owner", password: "correct horse battery" });
  });
  afterEach(() => t.cleanup());

  describe("requireSession (AC-02)", () => {
    it("sends a visitor without a cookie to the login page", async () => {
      const { requireSession } = await import("../src/app/_lib/session");
      expect(await redirectOf(() => requireSession())).toBe("/login");
    });

    it("sends a visitor with an unknown token to the login page", async () => {
      const { requireSession } = await import("../src/app/_lib/session");
      jar.set(COOKIE, { value: "forged" });
      expect(await redirectOf(() => requireSession())).toBe("/login");
    });

    it("returns the account for a valid session", async () => {
      const { requireSession } = await import("../src/app/_lib/session");
      const { token } = await createAuthService({ db: t.db }).login({ login: "owner", password: "correct horse battery" });
      jar.set(COOKIE, { value: token });
      expect(await requireSession()).toEqual({ accountId: expect.any(String) });
    });
  });

  describe("loginAction (AC-01, AC-03)", () => {
    const form = (login: string, password: string) => {
      const fd = new FormData();
      fd.set("login", login);
      fd.set("password", password);
      return fd;
    };

    it("AC-01: correct data set a __Host- cookie (httpOnly, Secure, SameSite=Lax, Path=/, no Domain) and lead to the dashboard", async () => {
      const { loginAction } = await import("../src/app/login/actions");
      expect(await redirectOf(() => loginAction({}, form("owner", "correct horse battery")))).toBe("/");
      const cookie = jar.get(COOKIE)!;
      expect(cookie.value.length).toBeGreaterThan(20);
      expect(cookie.options).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax", path: "/" });
      expect(cookie.options).not.toHaveProperty("domain");
      expect(cookie.options?.maxAge).toBe(30 * 24 * 60 * 60);
    });

    it("a wrong password and an unknown login give the same general refusal and set no cookie", async () => {
      const { loginAction } = await import("../src/app/login/actions");
      const wrong = await loginAction({}, form("owner", "nope"));
      const unknown = await loginAction({}, form("stranger", "nope"));
      expect(wrong).toEqual({ error: "Невірний логін або пароль" });
      expect(unknown).toEqual(wrong);
      expect(jar.size).toBe(0);
    });

    it("AC-03: after 10 failures the login is blocked with the same text for a known and an unknown login, even with the right password", async () => {
      const { loginAction } = await import("../src/app/login/actions");
      for (let i = 0; i < 10; i++) {
        await loginAction({}, form("owner", "nope"));
        await loginAction({}, form("stranger", "nope"));
      }
      const known = await loginAction({}, form("owner", "correct horse battery"));
      const unknown = await loginAction({}, form("stranger", "whatever"));
      expect(known).toEqual({ error: "Вхід заблоковано на 15 хвилин. Спробуйте пізніше", locked: true });
      expect(unknown).toEqual(known);
      expect(jar.size).toBe(0);
    });

    it("missing fields are a refusal, not a crash", async () => {
      const { loginAction } = await import("../src/app/login/actions");
      expect(await loginAction({}, new FormData())).toEqual({ error: "Невірний логін або пароль" });
    });
  });

  describe("logoutAction", () => {
    it("ends the session, clears the cookie and leads to the login page", async () => {
      const { logoutAction } = await import("../src/app/(app)/logout/actions");
      const auth = createAuthService({ db: t.db });
      const { token } = await auth.login({ login: "owner", password: "correct horse battery" });
      jar.set(COOKIE, { value: token });
      expect(await redirectOf(() => logoutAction())).toBe("/login");
      expect(jar.has(COOKIE)).toBe(false);
      expect(await auth.getSession(token)).toBeNull();
    });

    it("review G10: the cookie is expired with the same attributes (Secure, Path=/, no Domain), or a browser refuses to drop a __Host- cookie", async () => {
      const { logoutAction } = await import("../src/app/(app)/logout/actions");
      const { token } = await createAuthService({ db: t.db }).login({ login: "owner", password: "correct horse battery" });
      jar.set(COOKIE, { value: token });
      await redirectOf(() => logoutAction());
      expect(expired).toHaveLength(1);
      expect(expired[0].options).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
      expect(expired[0].options).not.toHaveProperty("domain");
    });

    it("without a session it refuses like every action (no direct POST)", async () => {
      const { logoutAction } = await import("../src/app/(app)/logout/actions");
      expect(await redirectOf(() => logoutAction())).toBe("/login");
    });
  });
});

describe("proxy (extra layer)", () => {
  const run = async (path: string, cookie?: string) => {
    const { proxy } = await import("../src/proxy");
    const headers = cookie ? { cookie: `${COOKIE}=${cookie}` } : undefined;
    return proxy(new NextRequest(`http://localhost${path}`, { headers }));
  };

  it("AC-02: a data address without a cookie is redirected to /login", async () => {
    for (const path of ["/", "/orders", "/stock", "/payouts/7"]) {
      const res = await run(path);
      expect(res.status).toBe(307);
      expect(new URL(res.headers.get("location")!).pathname).toBe("/login");
    }
  });

  it("lets /login and /healthz through without a cookie", async () => {
    for (const path of ["/login", "/healthz"]) {
      const res = await run(path);
      expect(res.headers.get("location")).toBeNull();
    }
  });

  it("lets a request with a session cookie through (the real check is in the page and the action)", async () => {
    expect((await run("/orders", "token")).headers.get("location")).toBeNull();
  });

  it("review G10: renews the cookie on every request so that 30 days count from the last activity, with the login attributes", async () => {
    const res = await run("/orders", "token");
    const set = res.headers.get("set-cookie") ?? "";
    expect(set).toContain(`${COOKIE}=token`);
    expect(set).toContain(`Max-Age=${30 * 24 * 60 * 60}`);
    expect(set).toMatch(/Secure/i);
    expect(set).toMatch(/HttpOnly/i);
    expect(set).toMatch(/SameSite=lax/i);
    expect(set).toContain("Path=/");
    expect(set).not.toMatch(/Domain=/i);
  });

  it("review G10: sets no cookie for a visitor without one or on the open pages", async () => {
    expect((await run("/login")).headers.get("set-cookie")).toBeNull();
    expect((await run("/healthz", "token")).headers.get("set-cookie")).toBeNull();
  });

  it("review G10: the cookie lifetime equals the session lifetime of the auth module", async () => {
    const { SESSION_COOKIE_MAX_AGE_SECONDS } = await import("../src/app/_lib/session-cookie");
    const { SESSION_TTL_MS } = await import("../src/modules/auth/app/service");
    expect(SESSION_COOKIE_MAX_AGE_SECONDS * 1000).toBe(SESSION_TTL_MS);
  });
});

describe("GET /healthz", () => {
  let t: TestDb;
  beforeEach(() => {
    t = makeTestDb();
    holder.db = t.db;
  });
  afterEach(() => t.cleanup());

  it("answers ok with the database state and no data", async () => {
    const { GET } = await import("../src/app/healthz/route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", db: "ok" });
  });

  it("is not 200 when the database is unavailable and reveals no details", async () => {
    const { GET } = await import("../src/app/healthz/route");
    t.db.$client.close();
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "error", db: "unavailable" });
  });
});
