import { describe, expect, it } from "vitest";
import { latestValidWeight } from "@/components/WeightTracking";
describe("latestValidWeight", () => {
  it("usa o registro mais recente", () => expect(latestValidWeight([{ logged_on: "2026-11-01", weight_kg: 80 }, { logged_on: "2026-11-10", weight_kg: 78 }])).toBe(78));
  it("ignora registro de 0 kg", () => expect(latestValidWeight([{ logged_on: "2026-11-01", weight_kg: 80 }, { logged_on: "2026-11-10", weight_kg: 0 }])).toBe(80));
});
