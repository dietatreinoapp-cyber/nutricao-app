import { describe, it, expect } from "vitest";
import { mainMacro, equivalentGrams, categorize } from "@/lib/food-tools";

describe("equivalência e categorias", () => {
  it("frango é proteína", () => expect(mainMacro({ carbs: 0, protein: 31, fat: 3.6 })).toBe("protein"));
  it("arroz é carboidrato", () => expect(mainMacro({ carbs: 28, protein: 2.5, fat: 0.2 })).toBe("carbs"));
  it("azeite é gordura", () => expect(mainMacro({ carbs: 0, protein: 0, fat: 100 })).toBe("fat"));
  it("mesmas calorias: 192 kcal de alimento com 96 kcal/100g = 200g", () => expect(equivalentGrams(192, 96)).toBeCloseTo(200));
  it("categoriza açougue", () => expect(categorize("Peito de frango grelhado")).toBe("Açougue e peixaria"));
  it("categoriza hortifrúti", () => expect(categorize("Banana prata")).toBe("Hortifrúti"));
});
