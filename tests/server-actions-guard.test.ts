import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Every `"use server"` file under src/app, found by walking the tree (no glob library needed). */
function serverActionFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return serverActionFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name) && /^\s*["']use server["']/.test(readFileSync(path, "utf8")) ? [path] : [];
  });
}

/** Every source file under a directory, tests excluded. */
function allSources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return allSources(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

/** The one action that must work without a session: it creates the session. */
const PUBLIC = new Set(["src/app/login/actions.ts"]);

describe("Server Actions check the session themselves (ADR-0001, ADR-0003, AC-02)", () => {
  const files = serverActionFiles("src/app").filter((f) => !PUBLIC.has(f.replaceAll("\\", "/")));

  it("finds the action files of the screens", () => {
    const names = files.map((f) => f.replaceAll("\\", "/"));
    for (const expected of ["stock", "orders", "orders/[id]", "payouts", "settings", "catalogs"]) {
      expect(names, expected).toContain(`src/app/(app)/${expected}/actions.ts`);
    }
  });

  it("review G7: no action hides from the check: no `export const x = async`, no re-exported function, no inline \"use server\" outside these files", () => {
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(text, `${file}: export const … = async`).not.toMatch(/^export const \w+\s*=\s*(async|\()/m);
      expect(text, `${file}: export default`).not.toMatch(/^export default/m);
      expect(text, `${file}: export { … } list`).not.toMatch(/^export\s*\{/m);
      expect(text, `${file}: export async function*`).not.toMatch(/^export async function\s*\*/m);
    }
    const inline = allSources("src/app").filter((f) => !serverActionFiles("src/app").includes(f) && /["']use server["']/.test(readFileSync(f, "utf8")));
    expect(inline, "a file with an inline \"use server\" that is not a whole-file action module").toEqual([]);
  });

  it("review G7: the only public action is loginAction, and it is the only export of the login actions file", () => {
    const text = readFileSync("src/app/login/actions.ts", "utf8");
    const exported = [...text.matchAll(/^export (?:async function|const|function) (\w+)/gm)].map((m) => m[1]);
    expect(exported).toEqual(["loginAction"]);
    expect([...PUBLIC]).toEqual(["src/app/login/actions.ts"]);
  });

  for (const file of files) {
    it(`${file}: every exported async function starts with requireSession()`, () => {
      const lines = readFileSync(file, "utf8").split("\n");
      const exported = lines.flatMap((line, index) => (/^export async function \w+/.test(line) ? [index] : []));
      expect(exported.length).toBeGreaterThan(0);
      for (const index of exported) {
        // The first statement of the body: the line after the signature, which ends with `{`.
        let body = index + 1;
        while (body < lines.length && !lines[index].trimEnd().endsWith("{") && !lines[body - 1].trimEnd().endsWith("{")) body += 1;
        expect(lines[body].trim(), `${file}: ${lines[index].trim()}`).toBe("await requireSession();");
      }
    });
  }
});
