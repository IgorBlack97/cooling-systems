import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { createServer, type IncomingHttpHeaders, request as httpRequest } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { readAccess, SESSION_COOKIE, signIn } from "@/shared/lib/access";

const HOST = "crm.example.com";
const PASSWORD = "correct horse battery";
const ENV = {
  PUBLIC_HOST: HOST,
  SESSION_KEY: "integration-key",
  USERS: JSON.stringify([{ login: "owner", password: PASSWORD }]),
};

const servers: ChildProcess[] = [];
let port: number;

async function startApp(env: Record<string, string>) {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const free = (probe.address() as AddressInfo).port;
  await new Promise((resolve) => probe.close(resolve));

  servers.push(
    spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(free)], {
      stdio: "ignore",
      env: { ...process.env, ...env },
    }),
  );
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      await fetch(`http://127.0.0.1:${free}`);
      return free;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  throw new Error("The application did not start in 30 seconds");
}

beforeAll(async () => {
  if (!existsSync(".next/BUILD_ID")) throw new Error("Run `pnpm build` first");
  port = await startApp(ENV);
}, 40_000);

afterEach(() => {
  vi.useRealTimers();
});
afterAll(() => {
  servers.forEach((server) => server.kill());
});

type Options = { to?: number; method?: string; headers?: Record<string, string>; body?: string };
type Reply = { status?: number; headers: IncomingHttpHeaders; body: string };

// fetch() does not let a caller replace Host, so the requests go through node:http.
function send(path: string, { to = port, method = "GET", headers = {}, body = "" }: Options = {}) {
  return new Promise<Reply>((resolve, reject) => {
    httpRequest({ host: "127.0.0.1", port: to, path, method, headers: { host: HOST, ...headers } }, (response) => {
      let text = "";
      response.on("data", (chunk) => (text += chunk));
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body: text }));
    })
      .on("error", reject)
      .end(body);
  });
}

function login(password: string, headers: Record<string, string> = {}) {
  return send("/api/login", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", ...headers },
    body: new URLSearchParams({ login: "Owner", password }).toString(),
  });
}

async function signedIn() {
  const cookie = (await login(PASSWORD)).headers["set-cookie"]?.[0];
  return cookie!.split(";")[0];
}

test("signing in opens the application for as long as a browser allows", async () => {
  const response = await login(PASSWORD);
  const cookie = response.headers["set-cookie"]![0];

  expect(response.status).toBe(303);
  expect(response.headers.location).toBe("/orders");
  for (const part of ["__Host-session=", "HttpOnly", "Secure", "SameSite=Lax", "Path=/", `Max-Age=${400 * 86_400}`]) {
    expect(cookie).toContain(part);
  }
  const orders = await send("/orders", { headers: { cookie: cookie.split(";")[0] } });
  expect(orders.status).toBe(200);
  expect(orders.body).toContain("Борг підряднику");
});

test("a wrong password opens nothing", async () => {
  const response = await login("wrong");

  expect(response.headers.location).toBe("/login?error=wrong");
  expect(response.headers["set-cookie"]).toBeUndefined();
});

test.each([
  "/",
  "/orders",
  "/orders/1",
  "/inventory",
  "/settings",
  "/api/logout",
  "/_next/image?url=x",
  "/_next/static/../../orders",
  "/_next/static/%2e%2e/%2e%2e/orders",
  "/login/../orders",
])("%s without a session leads to the login page", async (path) => {
  const response = await send(path);

  expect(response.status).toBe(307);
  expect(response.headers.location).toBe("/login");
  expect(response.body).toBe("/login");
});

test("an encoded slash does not lead out of the static files", async () => {
  const response = await send("/_next/static/..%2f..%2forders");

  expect(response.status).not.toBe(200);
  expect(response.body).not.toContain("Борг підряднику");
});

test("the login page has its styles but not the menu", async () => {
  const page = await send("/login");
  const chunk = readdirSync(".next/static", { recursive: true }).find((name) => String(name).endsWith(".css"));

  expect(page.status).toBe(200);
  expect(page.body).toContain("Увійти");
  expect(page.body).not.toContain("Головне меню");
  expect((await send(`/_next/static/${chunk}`)).status).toBe(200);
});

// Next.js runs a server action for a POST to any page, so none is accepted without a session.
test.each(["/login", "/orders", "/settings", "/_next/static/x"])("a POST to %s without a session is refused", async (path) => {
  const response = await send(path, { method: "POST", headers: { "next-action": "00", origin: `https://${HOST}` } });

  expect(response.status).toBe(401);
});

test("a changed cookie is not a session", async () => {
  const [header, payload] = (await signedIn()).split(".");

  expect((await send("/orders", { headers: { cookie: `${header}.${payload}.${"A".repeat(43)}` } })).status).toBe(307);
});

test("signing out removes the cookie", async () => {
  const response = await send("/api/logout", { method: "POST", headers: { cookie: await signedIn() } });

  expect(response.headers.location).toBe("/login");
  expect(response.headers["set-cookie"]).toEqual([expect.stringMatching(/^__Host-session=;.*Max-Age=0;/)]);
});

test("a visit renews a session older than a day, signing out does not", async () => {
  vi.useFakeTimers({ now: Date.now() - 2 * 86_400_000, toFake: ["Date"] });
  const token = await signIn(readAccess(ENV)!, "owner", PASSWORD);
  vi.useRealTimers();
  const old = { cookie: `${SESSION_COOKIE}=${token}` };

  const visit = await send("/orders", { headers: old });
  expect(visit.status).toBe(200);
  expect(visit.headers["set-cookie"]).toEqual([expect.stringContaining(`Max-Age=${400 * 86_400}`)]);
  const renewed = visit.headers["set-cookie"]![0].split(";")[0];
  expect(renewed).not.toBe(old.cookie);
  expect((await send("/orders", { headers: { cookie: renewed } })).headers["set-cookie"]).toBeUndefined();

  const left = await send("/api/logout", { method: "POST", headers: old });
  expect(left.headers["set-cookie"]).toEqual([expect.stringContaining("Max-Age=0;")]);
});

test("a form on another site cannot sign a visitor in", async () => {
  expect((await login(PASSWORD, { "sec-fetch-site": "cross-site" })).status).toBe(403);
});

test("ten wrong passwords stop their address and nobody else", async () => {
  const address = { "cf-connecting-ip": "203.0.113.7" };
  for (let attempt = 0; attempt < 10; attempt++) await login("wrong", address);

  expect((await login(PASSWORD, address)).headers.location).toBe("/login?error=limit");
  expect((await login(PASSWORD, { "cf-connecting-ip": "203.0.113.8" })).headers.location).toBe("/orders");
});

// The local address is not a way around the login, and a session does not open another address.
test("refuses another host", async () => {
  const cookie = await signedIn();

  expect((await send("/login", { headers: { host: "127.0.0.1:4888" } })).status).toBe(403);
  expect((await send("/orders", { headers: { host: "127.0.0.1:4888", cookie } })).status).toBe(403);
});

test("a half-filled configuration serves nothing", async () => {
  const broken = await startApp({ PUBLIC_HOST: HOST });

  for (const host of [HOST, "127.0.0.1:4888"]) {
    const response = await send("/orders", { to: broken, headers: { host } });
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.body).not.toContain("Борг підряднику");
  }
}, 40_000);
