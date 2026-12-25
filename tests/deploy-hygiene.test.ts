import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lines = (file: string) =>
  readFileSync(file, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "" && !l.startsWith("#"));

describe("review G8: private files stay out of git and out of the image", () => {
  it("git ignores spreadsheets and the folder the import file is put into", () => {
    const ignored = lines(".gitignore");
    expect(ignored).toContain("*.xlsx");
    expect(ignored).toContain("deploy/import/");
  });

  it("the docker build context drops .env files and spreadsheets at any depth, so the tunnel token never reaches a layer", () => {
    const ignored = lines(".dockerignore");
    expect(ignored).toContain("**/.env*");
    expect(ignored).toContain("**/*.xlsx");
    expect(ignored).toContain("deploy/");
  });

  it("the backup in the runbook takes the WAL files too and does not copy app.db alone", () => {
    const readme = readFileSync("deploy/README.md", "utf8");
    expect(readme).toContain("/data/app.db*");
    expect(readme).not.toMatch(/cp \/data\/app\.db \/backup/);
  });
});
