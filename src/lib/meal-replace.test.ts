import { describe, expect, it } from "vitest";
import { macroDiff, rankFoodIds, supportWhatsappUrl } from "./meal-replace";

const A = "11111111-1111-1111-1111-111111111111", B = "22222222-2222-2222-2222-222222222222", C = "33333333-3333-3333-3333-333333333333";
const rows = [{ items: [{ food_id: C }] }, { items: [{ food_id: A }, { food_id: B }] }, { items: [{ food_id: B }] }];

describe("meal replace rules", () => {
  it("frequentes ordena pelo número de registros", () => { expect(rankFoodIds(rows, "frequentes")[0]).toBe(B); });
  it("recentes ordena pelo registro mais novo", () => { expect(rankFoodIds(rows, "recentes")).toEqual([C, A, B]); });
  it("compara macros com a refeição da dieta", () => {
    expect(macroDiff({ kcal: 500, protein: 30, carbs: 50, fat: 10, fiber: 0 }, { kcal: 450, protein: 35, carbs: 40, fat: 10, fiber: 0 })).toEqual({ kcal: 50, protein: -5, carbs: 10, fat: 0 });
  });
  it("WhatsApp de suporte aponta para +55 51 9803-2055", () => { expect(supportWhatsappUrl()).toContain("wa.me/555198032055"); });
});
