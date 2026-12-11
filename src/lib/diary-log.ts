import { macrosFor, type Macros } from "@/lib/nutrition";

export type Food = { id: string; name: string } & Macros;
export type PlanItem = { foods: Food | null; grams: number | string; notes?: string | null };
export type RecipeInfo = { id: string; name: string; preparation?: string | null | undefined };
export type LogItem = {
  food_id: string;
  name: string;
  grams: number;
  planned_grams?: number;
  omitted?: boolean;
  item_type?: "food" | "recipe";
  recipe_id?: string;
  recipe_name?: string;
  recipe_preparation?: string | null;
  /** Nome do alimento original da dieta quando o paciente fez uma substituição. */
  replaces?: string;
  /** Observação do treinador para o alimento (ex.: opção de lanche personalizada). */
  notes?: string | null;
} & Macros;
export type MealLog = { id: string; meal_id: string | null; meal_name: string; source: string; items: LogItem[] } & Macros;
export type RecipeOption = RecipeInfo & { items: PlanItem[] };

export const MAX_MEAL_OPTIONS = 3;
/** Meal logs saved from the Água → Outras bebidas card (count in macros, hidden from refeições extras). */
export const OTHER_DRINK_LOG_SOURCE = "other_drink";
export const isOtherDrinkLog = (log: Pick<MealLog, "source">) => log.source === OTHER_DRINK_LOG_SOURCE;

export function toLogItems(list: PlanItem[]): LogItem[] {
  return list.filter((i) => i.foods).map((i) => ({
    food_id: i.foods!.id,
    name: i.foods!.name,
    grams: Number(i.grams),
    ...macrosFor(i.foods!, Number(i.grams)),
    ...(i.notes ? { notes: i.notes } : {}),
  }));
}

/** A recipe is stored as its ingredient rows, preserving its name and preparation for the diary UI. */
export function recipeToLogItems(recipe: RecipeOption, factor = 1): LogItem[] {
  const safeFactor = Number.isFinite(factor) && factor > 0 ? factor : 1;
  return toLogItems(recipe.items).map((item) => ({
    ...item,
    grams: item.grams * safeFactor,
    kcal: item.kcal * safeFactor,
    carbs: item.carbs * safeFactor,
    protein: item.protein * safeFactor,
    fat: item.fat * safeFactor,
    fiber: item.fiber * safeFactor,
    item_type: "recipe" as const,
    recipe_id: recipe.id,
    recipe_name: recipe.name,
    recipe_preparation: recipe.preparation ?? null,
  }));
}

export function withRecipe(items: LogItem[], recipe: RecipeInfo): LogItem[] {
  return items.map((item) => ({ ...item, item_type: "recipe" as const, recipe_id: recipe.id, recipe_name: recipe.name, recipe_preparation: recipe.preparation ?? null }));
}

/** Recreates per-100g values from a logged ingredient so portion controls use the same macro rules. */
export function foodFromLogItem(item: LogItem): Food {
  const factor = item.grams > 0 ? 100 / item.grams : 0;
  return {
    id: item.food_id,
    name: item.name,
    kcal: item.kcal * factor,
    carbs: item.carbs * factor,
    protein: item.protein * factor,
    fat: item.fat * factor,
    fiber: item.fiber * factor,
  };
}

export function canAddMealOption(currentCount: number): boolean {
  return currentCount >= 0 && currentCount < MAX_MEAL_OPTIONS;
}

export const MAX_MEAL_OPTION_NAME_LENGTH = 60;

/** Only the new option's selected foods are saved, without diet adjustment metadata. */
export function mealOptionItems(items: LogItem[]): LogItem[] {
  return items.filter((item) => !item.omitted && Number.isFinite(item.grams) && item.grams > 0)
    .map(({ planned_grams: _planned, omitted: _omitted, replaces: _replaces, ...item }) => item);
}

export function validMealOptionName(name: string): boolean {
  const length = name.trim().length;
  return length > 0 && length <= MAX_MEAL_OPTION_NAME_LENGTH;
}
