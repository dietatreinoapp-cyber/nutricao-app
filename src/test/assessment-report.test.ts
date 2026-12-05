import { describe, expect, it } from "vitest";
import { composition, daysBetween, deltaTone, orderPair } from "@/lib/assessment-report";

describe("assessment report", () => {
  it("decomposes fat and lean mass", () => {
    const c = composition({ weight_kg: 80, body_fat_pct: 20 });
    expect(c.fat).toBe(16); expect(c.lean).toBe(64);
  });
  it("no composition without body fat", () => expect(composition({ weight_kg: 80, body_fat_pct: null }).fat).toBeNull());
  it("counts days between assessments", () => expect(daysBetween("2026-01-01", "2026-03-01")).toBe(59));
  it("puts older first", () => expect(orderPair({ assessed_on: "2026-05-01" }, { assessed_on: "2026-01-01" })[0].assessed_on).toBe("2026-01-01"));
  it("lean gain is good, fat gain is bad", () => { expect(deltaTone(2, true)).toBe("good"); expect(deltaTone(2)).toBe("bad"); });
});
