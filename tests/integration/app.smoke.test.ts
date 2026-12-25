import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { get } from "node:http";
import { connect, createServer } from "node:net";
import { networkInterfaces } from "node:os";
import { afterAll, beforeAll, expect, test } from "vitest";

let server: ChildProcess;
let baseUrl: string;
let port: number;

// A free port keeps the test independent of an app already running on 4888.
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });
}

beforeAll(async () => {
  if (!existsSync(".next/BUILD_ID")) throw new Error("Run `pnpm build` first");

  port = await freePort();
  baseUrl = `http://127.0.0.1:${port}`;
  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    { stdio: "ignore" },
  );

  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      await fetch(baseUrl);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  throw new Error("The application did not start in 30 seconds");
}, 40_000);

afterAll(() => {
  server?.kill();
});

// fetch() does not let a caller replace Host, so the requests go through node:http.
type Reply = { status?: number; body: string; location?: string };

function request(host: string, path = "/orders"): Promise<Reply> {
  return new Promise((resolve, reject) => {
    get({ host: "127.0.0.1", port, path, headers: { host } }, (response) => {
      let body = "";
      response.on("data", (chunk) => (body += chunk));
      response.on("end", () => resolve({ status: response.statusCode, body, location: response.headers.location }));
    }).on("error", reject);
  });
}

test("opens the order list from the start page", async () => {
  const response = await request("127.0.0.1:4888", "/");

  expect(response.status).toBe(307);
  expect(response.location).toBe("/orders");
});

test.each(["127.0.0.1:4888", "localhost:4888"])("serves the application to %s", async (host) => {
  const response = await request(host);

  expect(response.status).toBe(200);
  expect(response.body).toContain("cooling-crm");
});

test.each(["evil.example:4888", "192.168.1.5:4888", "127.0.0.1"])("refuses the host %s", async (host) => {
  const response = await request(host);

  expect(response.status).toBe(403);
  expect(response.body).not.toContain("cooling-crm");
});

// The test starts the server with its own flags, so the real commands are checked here.
test.each(["dev", "start"])("the %s command listens on this computer only (AC-25)", (name) => {
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));

  expect(scripts[name]).toContain("-H 127.0.0.1 ");
});

const networkAddress = Object.values(networkInterfaces())
  .flat()
  .find((address) => address?.family === "IPv4" && !address.internal)?.address;

test.skipIf(!networkAddress)("is not reachable on a network address", async () => {
  const reached = await new Promise<boolean>((resolve) => {
    const socket = connect({ host: networkAddress, port, timeout: 2000 });
    const done = (result: boolean) => {
      socket.destroy();
      resolve(result);
    };
    socket.on("connect", () => done(true));
    socket.on("error", () => done(false));
    socket.on("timeout", () => done(false));
  });

  expect(reached).toBe(false);
});
