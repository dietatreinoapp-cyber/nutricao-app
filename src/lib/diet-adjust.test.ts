import { describe, expect, it } from "vitest";
import { computeAdjustment, equivalentByDominantMacro, ringStatus } from "./diet-adjust";
import { parseRich, splitBold } from "./rich-text";

const rice = { id: "a", grams: 100, kcal: 130, carbs: 28, protein: 2.5, fat: 0.2 };
const oil = { id: "b", grams: 10, kcal: 884, carbs: 0, protein: 0, fat: 100 };
const chicken = { id: "c", grams: 100, kcal: 165, carbs: 0, protein: 31, fat: 3.6 };

describe("ringStatus", () => {
  it("green inside target, orange approaching, red when over", () => {
    expect(ringStatus(95, 100)).toBe("ok");
    expect(ringStatus(80, 100)).toBe("near");
    expect(ringStatus(110, 100)).toBe("over");
    expect(ringStatus(50, 0)).toBe("empty");
  });
});

describe("computeAdjustment", () => {
  it("-65 kcal from carbs only changes the carb food", () => {
    expect(computeAdjustment([rice, oil, chicken], "kcal", -65, "carbs")).toEqual([{ id: "a", before: 100, after: 50 }]);
  });
  it("+50 g carbs adds 200 kcal to carb foods", () => {
    expect(computeAdjustment([rice, chicken], "carbs", 50, "proportional")).toEqual([{ id: "a", before: 100, after: 254 }]);
  });
  it("never goes below zero grams", () => {
    expect(computeAdjustment([oil], "kcal", -5000, "fat")).toEqual([{ id: "b", before: 10, after: 0 }]);
  });
  it("returns null when no food matches", () => {
    expect(computeAdjustment([chicken], "kcal", 100, "fat")).toBeNull();
  });
});

describe("equivalentByDominantMacro", () => {
  it("150 g de arroz equivalem a 300 g de batata pelos carboidratos", () => {
    const potato = { kcal: 52, carbs: 14, protein: 1.4, fat: 0.1 };
    expect(equivalentByDominantMacro(rice, 150, potato)).toEqual({ macro: "carbs", grams: 300 });
  });
  it("usa proteína quando ela predomina no alimento original", () => {
    const tofu = { kcal: 76, carbs: 1.9, protein: 8, fat: 4.8 };
    expect(equivalentByDominantMacro(chicken, 100, tofu)).toEqual({ macro: "protein", grams: 387.5 });
  });
  it("usa gordura quando ela predomina no alimento original", () => {
    const oliveOil = { kcal: 884, carbs: 0, protein: 0, fat: 100 };
    expect(equivalentByDominantMacro(oil, 15, oliveOil)).toEqual({ macro: "fat", grams: 15 });
  });
  it("não inventa equivalência quando o substituto não contém o macro", () => {
    expect(equivalentByDominantMacro(chicken, 100, oil)).toBeNull();
  });
});

describe("rich text", () => {
  it("parses lists, checklists and bold", () => {
    expect(parseRich("Tomar:\n- Creatina 5 g\n[x] Whey\n1. Manhã")).toEqual([
      { type: "p", text: "Tomar:" }, { type: "ul", items: ["Creatina 5 g"] },
      { type: "check", items: [{ done: true, text: "Whey" }] }, { type: "ol", items: ["Manhã"] },
    ]);
    expect(splitBold("a **b** c")).toEqual([{ bold: false, text: "a " }, { bold: true, text: "b" }, { bold: false, text: " c" }]);
  });
});
