import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { type Browser, chromium, type Page } from "playwright";

// The application accepts only its own Host, so the browser keeps asking for port 4888
// while the connection goes to a free one. An app already running on 4888 is left alone.
export const BASE_URL = "http://127.0.0.1:4888";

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

async function waitForServer(port: number) {
  const deadline = Date.now() + 30_000;
  while (true) {
    try {
      await fetch(`http://127.0.0.1:${port}`);
      return;
    } catch {
      if (Date.now() > deadline) throw new Error("The application did not start in 30 seconds");
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
}

export async function startApp(env: Record<string, string> = {}) {
  if (!existsSync(".next/BUILD_ID")) throw new Error("Run `pnpm build` first");

  const port = await freePort();
  const server: ChildProcess = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    { stdio: "ignore", env: { ...process.env, ...env } },
  );

  let browser: Browser;
  try {
    await waitForServer(port);
    browser = await chromium.launch({
      args: [`--host-resolver-rules=MAP 127.0.0.1:4888 127.0.0.1:${port}`],
    });
  } catch (error) {
    // The caller gets nothing to stop, so the server must not outlive the failure.
    server.kill();
    throw error;
  }

  return {
    async open(path: string): Promise<Page> {
      const page = await browser.newPage({ baseURL: BASE_URL, locale: "uk-UA" });
      page.setDefaultTimeout(5_000);
      await page.goto(path);
      return page;
    },
    async stop() {
      await browser.close();
      server.kill();
    },
  };
}

export type App = Awaited<ReturnType<typeof startApp>>;
