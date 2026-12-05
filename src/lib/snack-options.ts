import { macrosFor, sumMacros, type Macros } from "@/lib/nutrition";

export type SnackFood = { id: string; name: string; kcal: number; carbs: number; protein: number; fat: number; fiber: number };
export type SnackItem = { food_id: string; grams: number; foods: SnackFood | null };
export type SnackVariation = { label: string; factor: number; kcal: number; macros: Macros; items: { food: SnackFood; grams: number }[] };

/** Acréscimos calóricos sobre a receita base: base, +200 kcal e +400 kcal (ex.: 300 → 500 → 700). */
export const SNACK_KCAL_STEPS = [0, 200, 400] as const;

export function snackBaseMacros(items: SnackItem[]): Macros {
  return sumMacros(items.filter((i) => i.foods).map((i) => macrosFor(i.foods!, Number(i.grams))));
}

/** Gera as 3 variações calóricas escalando proporcionalmente todos os ingredientes. */
export function snackVariations(items: SnackItem[]): SnackVariation[] {
  const base = snackBaseMacros(items);
  if (base.kcal <= 0) return [];
  return SNACK_KCAL_STEPS.map((step, i) => {
    const factor = (base.kcal + step) / base.kcal;
    const scaled = items.filter((it) => it.foods).map((it) => ({ food: it.foods!, grams: Math.round(Number(it.grams) * factor) }));
    const macros = sumMacros(scaled.map((s) => macrosFor(s.food, s.grams)));
    return { label: `Opção ${i + 1}`, factor, kcal: macros.kcal, macros, items: scaled };
  });
}

/**
 * Índice persistido da variação (0, 1 ou 2). Compara pelo rótulo porque cada
 * chamada de snackVariations cria novos objetos: indexOf por referência falharia
 * e devolveria -1, violando o CHECK de meal_snack_options.variation_index.
 */
export function snackVariationIndex(variations: SnackVariation[], variation: SnackVariation): number {
  const index = variations.findIndex((v) => v.label === variation.label);
  return index >= 0 && index < SNACK_KCAL_STEPS.length ? index : -1;
}

/** Retorna a variação com calorias mais próximas da refeição alvo. */
export function closestVariation(variations: SnackVariation[], targetKcal: number): SnackVariation | null {
  if (!variations.length) return null;
  return variations.reduce((best, v) => (Math.abs(v.kcal - targetKcal) < Math.abs(best.kcal - targetKcal) ? v : best));
}

export const SNACK_CATEGORIES = ["Doces", "Salgados", "Shakes", "Pré-treino", "Pós-treino", "Receitas", "Outros"] as const;

/** Modo de preparo guardado como uma etapa por linha; remove numeração digitada ("1.", "Passo 2:"). */
export function parseSteps(text: string | null | undefined): string[] {
  return (text ?? "").split(/\r?\n/).map((l) => l.replace(/^\s*(passo\s*)?\d+\s*[.):-]?\s*/i, "").trim()).filter(Boolean);
}
export function joinSteps(steps: string[]): string | null {
  const s = steps.map((x) => x.trim()).filter(Boolean);
  return s.length ? s.join("\n") : null;
}

/** Variação prescrita: a fixada pelo profissional; sem escolha salva, a mais próxima da refeição. */
export function prescribedVariation(variations: SnackVariation[], fixedIndex: number | null | undefined, targetKcal: number): SnackVariation | null {
  if (fixedIndex != null && variations[fixedIndex]) return variations[fixedIndex]!;
  return closestVariation(variations, targetKcal);
}

export type SnackCustomItem = { food_id: string; grams: number; notes?: string | null; foods: SnackFood };
export type LinkedSnack = {
  id: string;
  variation_index?: number | null;
  custom_items?: SnackCustomItem[] | null | unknown;
  snack_options: {
    id: string;
    name: string;
    preparation: string | null;
    notes: string | null;
    snack_option_items: SnackItem[];
  } | null;
};

/** Uma receita vinculada é apenas alternativa da refeição, nunca uma refeição filha no corpo da dieta. */
export function snackPrescription(link: LinkedSnack, targetKcal = 0) {
  const snack = link.snack_options;
  if (!snack) return null;
  const custom = Array.isArray(link.custom_items) ? (link.custom_items as SnackCustomItem[]).filter((i) => i.foods && Number(i.grams) > 0) : [];
  const variation = prescribedVariation(snackVariations(snack.snack_option_items), link.variation_index ?? 0, targetKcal);
  if (!variation && !custom.length) return null;
  return {
    id: link.id,
    name: snack.name,
    notes: snack.notes,
    preparation: snack.preparation,
    kind: "Opção de lanche",
    items: custom.length
      ? custom.map((item) => ({ foods: item.foods, grams: Number(item.grams), ...(item.notes ? { notes: item.notes as string | null } : {}) }))
      : variation!.items.map((item): { foods: SnackFood; grams: number; notes?: string | null } => ({ foods: item.food, grams: item.grams })),
  };
}
