import { describe, expect, it } from "vitest";
import { activeOrCurrent } from "./archived-options";

const records = [
  { id: "a", name: "Активний", archivedAt: null },
  { id: "b", name: "Архівний поточний", archivedAt: "2026-12-01T00:00:00.000Z" },
  { id: "c", name: "Архівний інший", archivedAt: "2026-12-02T00:00:00.000Z" },
];

describe("activeOrCurrent (review R10, AC-64)", () => {
  it("offers the active records and the archived ones the record already points to, marked as archived", () => {
    expect(activeOrCurrent(records, ["b"])).toEqual([
      { id: "a", name: "Активний" },
      { id: "b", name: "Архівний поточний (в архіві)" },
    ]);
  });

  it("offers no archived record when the record points to none", () => {
    expect(activeOrCurrent(records, [])).toEqual([{ id: "a", name: "Активний" }]);
  });

  it("accepts several current records (the components of a kit)", () => {
    expect(activeOrCurrent(records, ["b", "c"]).map((o) => o.id)).toEqual(["a", "b", "c"]);
  });
});
