import { describe, it, expect } from "vitest";
import { ageFrom, sortByRecent } from "@/lib/nutrition";

describe("ageFrom", () => {
  it("counts the birthday only once reached", () => {
    expect(ageFrom("1990-10-20", new Date(2026, 9, 15))).toBe(35);
    expect(ageFrom("1990-10-15", new Date(2026, 9, 15))).toBe(36);
  });
  it("returns null without date", () => expect(ageFrom(null)).toBeNull());
});

describe("sortByRecent", () => {
  it("puts recently used foods first, then alphabetical", () => {
    const f = [{ id: "a", name: "Arroz" }, { id: "b", name: "Banana" }, { id: "c", name: "Carne" }];
    expect(sortByRecent(f, ["c", "b", "c"]).map((x) => x.id)).toEqual(["c", "b", "a"]);
  });
});
