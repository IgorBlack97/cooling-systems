import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Every whole-file `"use server"` module under a directory, found by walking the tree (no glob library needed). */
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

/**
 * What a Server Actions module may export: `export async function name(` (its first statement is checked below)
 * and types. Anything else is a way to publish an action the first-statement check cannot see:
 * `export const x: T = async …`, `export const x = wrap(async …)`, `export let`, `export { … }`, `export default`,
 * `export * from`, a sync `export function`, a generator.
 */
export function exportViolations(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => /^export\b/.test(l))
    .filter((l) => !/^export async function \w+\s*[(<]/.test(l) && !/^export (type|interface) \w+/.test(l));
}

describe("the export rule of a Server Actions module catches every way to hide an action", () => {
  const bad = [
    "export const x = async () => {};",
    "export const x: Action = async () => {};",
    "export const x = wrap(async () => {});",
    "export let x = async () => {};",
    "export { a, b };",
    "export default async function () {}",
    "export * from './other';",
    "export function sync() {}",
    "export async function* gen() {}",
  ];
  for (const line of bad) it(`refuses: ${line}`, () => expect(exportViolations(line)).toEqual([line]));

  it("allows async functions and types", () => {
    expect(exportViolations("export async function save(input: In): Promise<void> {\nexport type Reply = { ok: boolean };\nexport interface Props {}")).toEqual([]);
  });
});

describe("Server Actions check the session themselves (ADR-0001, ADR-0003, AC-02)", () => {
  const all = serverActionFiles("src");
  const files = all.filter((f) => !PUBLIC.has(f.replaceAll("\\", "/")));

  it("finds the action files of the screens", () => {
    const names = files.map((f) => f.replaceAll("\\", "/"));
    for (const expected of ["stock", "orders", "orders/[id]", "payouts", "settings", "catalogs", "logout"]) {
      expect(names, expected).toContain(`src/app/(app)/${expected}/actions.ts`);
    }
  });

  it("review R7: every action file, the login one too, exports only async functions and types", () => {
    for (const file of all) expect(exportViolations(readFileSync(file, "utf8")), file).toEqual([]);
  });

  it("review R7: no inline \"use server\" anywhere in src outside the whole-file action modules, and none after a leading comment", () => {
    const inline = allSources("src").filter((f) => !all.includes(f) && /["']use server["']/.test(readFileSync(f, "utf8")));
    expect(inline, "a file with an inline \"use server\" that is not a whole-file action module").toEqual([]);
  });

  it("review G7: the only public action is loginAction, and it is the only function exported from the login actions file", () => {
    const text = readFileSync("src/app/login/actions.ts", "utf8");
    const exported = [...text.matchAll(/^export async function (\w+)/gm)].map((m) => m[1]);
    expect(exported).toEqual(["loginAction"]);
    expect([...PUBLIC]).toEqual(["src/app/login/actions.ts"]);
    expect(all.map((f) => f.replaceAll("\\", "/"))).toContain("src/app/login/actions.ts");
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
