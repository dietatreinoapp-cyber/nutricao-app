import { describe, it, expect } from "vitest";
import { closestVariation, snackVariations } from "@/lib/snack-options";

const banana = { id: "b", name: "Banana", kcal: 100, carbs: 25, protein: 1, fat: 0, fiber: 2 };
const whey = { id: "w", name: "Whey", kcal: 400, carbs: 10, protein: 80, fat: 5, fiber: 0 };
// 200g banana (200 kcal) + 25g whey (100 kcal) = 300 kcal
const items = [{ food_id: "b", grams: 200, foods: banana }, { food_id: "w", grams: 25, foods: whey }];

describe("opções de lanches", () => {
  it("receita de 300 kcal gera variações de 300, 500 e 700 kcal", () => {
    const v = snackVariations(items).map((x) => Math.round(x.kcal));
    expect(v[0]).toBe(300);
    expect(Math.abs(v[1]! - 500)).toBeLessThanOrEqual(5);
    expect(Math.abs(v[2]! - 700)).toBeLessThanOrEqual(5);
  });
  it("escolhe a variação mais próxima da refeição alvo", () => {
    expect(closestVariation(snackVariations(items), 560)?.label).toBe("Opção 2");
    expect(closestVariation(snackVariations(items), 250)?.label).toBe("Opção 1");
  });
});

import { parseSteps, prescribedVariation, snackPrescription, snackVariationIndex } from "@/lib/snack-options";
describe("índice da variação de lanche", () => {
  it("identifica a variação escolhida mesmo vinda de outra chamada (nunca -1)", () => {
    const chosen = snackVariations(items);
    chosen.forEach((variation, expected) => {
      const index = snackVariationIndex(snackVariations(items), variation);
      expect(index).toBe(expected);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThanOrEqual(2);
    });
  });
});
describe("prescrição de lanches", () => {
  it("variação fixada pelo profissional prevalece sobre a mais próxima", () => {
    expect(prescribedVariation(snackVariations(items), 2, 300)?.label).toBe("Opção 3");
    expect(prescribedVariation(snackVariations(items), null, 560)?.label).toBe("Opção 2");
  });
  it("modo de preparo vira passos numerados sem duplicar numeração", () => {
    expect(parseSteps("1. Bata a banana\n\nPasso 2: Sirva")).toEqual(["Bata a banana", "Sirva"]);
  });
  it("lanche vinculado oferece a variação escolhida e o modo de preparo sem virar refeição da dieta", () => {
    const option = snackPrescription({
      id: "vínculo-1",
      variation_index: 1,
      snack_options: {
        id: "receita-1",
        name: "Vitamina proteica",
        preparation: "1. Bata tudo",
        notes: "Servir gelado",
        snack_option_items: items,
      },
    });
    expect(option).toMatchObject({
      id: "vínculo-1",
      name: "Vitamina proteica",
      preparation: "1. Bata tudo",
      notes: "Servir gelado",
      kind: "Opção de lanche",
    });
    expect(option?.items).toEqual([
      { foods: banana, grams: 333 },
      { foods: whey, grams: 42 },
    ]);
    expect(option).not.toHaveProperty("parent_meal_id");
  });
});

import { snackPrescription as _sp } from "@/lib/snack-options";
import { splitMarks as _sm } from "@/lib/rich-text";
describe("opção de lanche ajustada pelo treinador", () => {
  const food = { id: "f1", name: "Aveia", kcal: 400, carbs: 60, protein: 14, fat: 8, fiber: 9 };
  const link = { id: "l1", variation_index: 0, snack_options: { id: "s", name: "Mingau", preparation: null, notes: null, snack_option_items: [{ food_id: "f1", grams: 50, foods: food }] } };
  it("usa gramas e observação personalizadas quando existem", () => {
    const p = _sp({ ...link, custom_items: [{ food_id: "f1", grams: 70, notes: "sem açúcar", foods: food }] })!;
    expect(p.items[0]).toMatchObject({ grams: 70, notes: "sem açúcar" });
  });
  it("sem ajuste mantém a receita original", () => {
    expect(_sp({ ...link, custom_items: null })!.items[0]!.grams).toBe(50);
  });
});
describe("observações com sublinhado", () => {
  it("reconhece __sublinhado__ e **negrito**", () => {
    expect(_sm("a __b__ **c**")).toEqual([{ bold: false, underline: false, text: "a " }, { bold: false, underline: true, text: "b" }, { bold: false, underline: false, text: " " }, { bold: true, underline: false, text: "c" }]);
  });
});
