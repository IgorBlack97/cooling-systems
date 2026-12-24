import { describe, expect, it } from "vitest";
import { AppError } from "../../../shared/errors";
import { canArchiveComponent, canDelete, normalizeName, validateName, validateThreshold } from "./catalog";

const errorOf = (fn: () => unknown): AppError => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    return e as AppError;
  }
  throw new Error("expected an AppError");
};

describe("normalizeName", () => {
  it("trims the edges and keeps the case", () => {
    expect(normalizeName("  Кулер 120 ")).toBe("Кулер 120");
    expect(normalizeName("кулер")).toBe("кулер");
  });
});

describe("validateName (AC-63)", () => {
  const active = [
    { id: "1", name: "Кулер" },
    { id: "2", name: "Блок живлення" },
  ];

  it("returns the normalized name when it is free", () => {
    expect(validateName("  Контролер ", active)).toBe("Контролер");
  });

  it.each(["", "   "])("rejects an empty name %j", (name) => {
    const err = errorOf(() => validateName(name, active));
    expect(err.code).toBe("validation.name");
    expect(err.message).toBe("Назва має бути непорожньою та унікальною");
  });

  it("rejects a name that matches another active record, also after trimming", () => {
    expect(errorOf(() => validateName(" Кулер ", active)).code).toBe("validation.name");
  });

  it("compares exactly: a different letter case is a different name (TBD-6)", () => {
    expect(validateName("кулер", active)).toBe("кулер");
  });

  it("lets a record keep its own name when renaming (AC-74)", () => {
    expect(validateName("Кулер", active, "1")).toBe("Кулер");
  });

  it("still rejects renaming onto another record's name", () => {
    expect(errorOf(() => validateName("Кулер", active, "2")).code).toBe("validation.name");
  });

  it("allows a name equal to an archived record: only active ones are passed in", () => {
    expect(validateName("Старий кулер", active)).toBe("Старий кулер");
  });
});

describe("validateThreshold (AC-38)", () => {
  it.each([
    ["", null],
    ["   ", null],
    [null, null],
    [undefined, null],
    ["0", 0],
    [0, 0],
    [" 7 ", 7],
    [12, 12],
  ])("accepts %j as %j", (raw, expected) => {
    expect(validateThreshold(raw as string | number | null | undefined)).toBe(expected);
  });

  it.each(["-1", "2,5", "2.5", "abc", "1e3", -1, 2.5, Number.NaN])("rejects %j", (raw) => {
    const err = errorOf(() => validateThreshold(raw));
    expect(err.code).toBe("validation.threshold");
    expect(err.message).toBe("Поріг має бути цілим числом не меншим за нуль");
  });
});

describe("canArchiveComponent (AC-73)", () => {
  it("allows archiving a component with no stock that is in no active preset", () => {
    expect(() => canArchiveComponent({ remaining: 0, inActivePresets: 0 })).not.toThrow();
  });

  it("blocks when stock remains", () => {
    const err = errorOf(() => canArchiveComponent({ remaining: 3, inActivePresets: 0 }));
    expect(err.code).toBe("catalog.archive_blocked");
    expect(err.message).toContain("залишок");
  });

  it("blocks when the component is in an active preset", () => {
    expect(errorOf(() => canArchiveComponent({ remaining: 0, inActivePresets: 1 })).code).toBe("catalog.archive_blocked");
  });
});

describe("canDelete (AC-64)", () => {
  it("allows deleting a record nobody used", () => {
    expect(() => canDelete({ usedCount: 0 })).not.toThrow();
  });

  it("blocks deleting a used record and says it can only be archived", () => {
    const err = errorOf(() => canDelete({ usedCount: 2 }));
    expect(err.code).toBe("catalog.in_use");
    expect(err.message).toContain("архів");
  });
});
