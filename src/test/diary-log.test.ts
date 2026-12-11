import { describe, expect, it } from "vitest";
import { canAddMealOption, isOtherDrinkLog, OTHER_DRINK_LOG_SOURCE, recipeToLogItems, withRecipe } from "@/lib/diary-log";

const food = { id: "food-1", name: "Frango", kcal: 165, carbs: 0, protein: 31, fat: 3.6, fiber: 0 };

describe("diary recipes and options", () => {
  it("scales every recipe ingredient and preserves its preparation", () => {
    const items = recipeToLogItems({ id: "recipe-1", name: "Frango", preparation: "Grelhe", items: [{ foods: food, grams: 100 }] }, 1.5);
    expect(items[0]).toMatchObject({ grams: 150, kcal: 247.5, protein: 46.5, recipe_id: "recipe-1", recipe_preparation: "Grelhe", item_type: "recipe" });
  });
  it("marks added ingredients as part of the same recipe", () => {
    const [item] = withRecipe(recipeToLogItems({ id: "r", name: "R", items: [{ foods: food, grams: 100 }] }), { id: "r", name: "R", preparation: "Misture" });
    expect(item).toMatchObject({ recipe_id: "r", recipe_preparation: "Misture" });
  });
  it("identifies Outras bebidas logs by source", () => {
    expect(OTHER_DRINK_LOG_SOURCE).toBe("other_drink");
    expect(isOtherDrinkLog({ source: "other_drink" })).toBe(true);
    expect(isOtherDrinkLog({ source: "custom" })).toBe(false);
  });
  it("allows at most three saved meal options", () => {
    expect(canAddMealOption(2)).toBe(true);
    expect(canAddMealOption(3)).toBe(false);
    expect(canAddMealOption(4)).toBe(false);
  });
});
