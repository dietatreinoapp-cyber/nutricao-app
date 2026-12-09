import { describe, expect, it } from "vitest";
import { aggregateDiaryProgress } from "@/lib/diary-progress-charts";

describe("aggregateDiaryProgress", () => {
  const points = [
    { date: "2026-10-12", value: 76, meta: 75 }, // segunda
    { date: "2026-10-13", value: 75.5, meta: 75 },
    { date: "2026-10-19", value: 75, meta: 74.8 }, // segunda
  ];

  it("labels Mondays in dia mode", () => {
    const rows = aggregateDiaryProgress(points, "dia");
    expect(rows).toHaveLength(3);
    expect(rows[0]?.tickLabel).toBe("12/10");
    expect(rows[1]?.tickLabel).toBe("");
    expect(rows[2]?.tickLabel).toBe("19/10");
  });

  it("aggregates weeks with month labels in semana mode", () => {
    const rows = aggregateDiaryProgress(points, "semana", "avg");
    expect(rows).toHaveLength(2);
    expect(rows[0]?.tickLabel).toBe("10/26");
    expect(rows[0]?.value).toBe(75.8);
  });
});