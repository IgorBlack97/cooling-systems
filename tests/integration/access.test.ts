import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer, get, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterAll, beforeAll, expect, test } from "vitest";

const HOST = "crm.example.com";
const AUDIENCE = "crm-audience";

const servers: ChildProcess[] = [];
let certs: Server;
let issuer: string;
let privateKey: CryptoKey;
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

  const pair = await generateKeyPair("RS256");
  privateKey = pair.privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), alg: "RS256", kid: "test" };

  // Stands in for https://<team>.cloudflareaccess.com.
  certs = createServer((request, response) => {
    if (request.url !== "/cdn-cgi/access/certs") response.statusCode = 404;
    response.end(JSON.stringify({ keys: [jwk] }));
  });
  await new Promise<void>((resolve) => certs.listen(0, "127.0.0.1", resolve));
  issuer = `http://127.0.0.1:${(certs.address() as AddressInfo).port}`;

  port = await startApp({
    PUBLIC_HOST: HOST,
    ACCESS_ISSUER: issuer,
    ACCESS_AUDIENCE: AUDIENCE,
    ACCESS_EMAILS: "owner@example.com",
  });
}, 40_000);

afterAll(() => {
  servers.forEach((server) => server.kill());
  certs?.close();
});

function sign(email: string) {
  return new SignJWT({ email })
    .setProtectedHeader({ alg: "RS256", kid: "test" })
    .setIssuer(issuer)
    .setAudience(AUDIENCE)
    .setExpirationTime("1h")
    .sign(privateKey);
}

function request(to: number, headers: Record<string, string>, path = "/orders") {
  return new Promise<{ status?: number; body: string }>((resolve, reject) => {
    get({ host: "127.0.0.1", port: to, path, headers }, (response) => {
      let body = "";
      response.on("data", (chunk) => (body += chunk));
      response.on("end", () => resolve({ status: response.statusCode, body }));
    }).on("error", reject);
  });
}

test("serves the owner who came through Cloudflare Access", async () => {
  const response = await request(port, { host: HOST, "cf-access-jwt-assertion": await sign("owner@example.com") });

  expect(response.status).toBe(200);
  expect(response.body).toContain("cooling-crm");
});

test.each(["/", "/orders", "/settings", "/_next/static/none.js"])("refuses %s without a token", async (path) => {
  const response = await request(port, { host: HOST }, path);

  expect(response.status).toBe(403);
  expect(response.body).not.toContain("cooling-crm");
});

test("refuses another person", async () => {
  const response = await request(port, { host: HOST, "cf-access-jwt-assertion": await sign("stranger@example.com") });

  expect(response.status).toBe(403);
});

// The local address is not a way around the token, and a token does not open another address.
test("refuses another host", async () => {
  const token = await sign("owner@example.com");

  expect((await request(port, { host: "127.0.0.1:4888" })).status).toBe(403);
  expect((await request(port, { host: "127.0.0.1:4888", "cf-access-jwt-assertion": token })).status).toBe(403);
});

test("a half-filled configuration serves nothing", async () => {
  const broken = await startApp({ PUBLIC_HOST: HOST });

  for (const host of [HOST, "127.0.0.1:4888"]) {
    const response = await request(broken, { host });
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.body).not.toContain("cooling-crm");
  }
}, 40_000);
