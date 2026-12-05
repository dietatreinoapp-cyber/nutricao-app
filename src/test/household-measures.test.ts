import { describe, expect, it } from "vitest";
import { householdMeasures } from "@/lib/household-measures";

describe("householdMeasures", () => {
  it("arroz cozido: xícara de 158 g e colher cheia de 25 g", () => {
    const m = householdMeasures("Arroz, tipo 1, cozido");
    expect(m.find((x) => x.label === "1 xícara")?.grams).toBe(158);
    expect(m.find((x) => x.label === "1 colher de sopa cheia")?.grams).toBe(25);
  });
  it("feijão: concha média de 130 g", () => {
    expect(householdMeasures("Feijão, carioca, cozido").find((x) => x.label === "1 concha média")?.grams).toBe(130);
  });
  it("azeite: colher de sopa 9 g e de chá 4,5 g", () => {
    const m = householdMeasures("Azeite, de oliva, extra virgem");
    expect(m.map((x) => x.grams)).toEqual([4.5, 9]);
  });
  it("arroz cru não recebe medida de cozido", () => {
    expect(householdMeasures("Arroz, integral, cru")).toEqual([]);
  });
});
