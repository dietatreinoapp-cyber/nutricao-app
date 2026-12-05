// Regras browser-safe do editor de dietas: cores dos anéis e ajuste rápido (delta).
export type RingStatus = "empty" | "low" | "near" | "ok" | "over";

/** verde dentro do alvo (90–105%), laranja ao se aproximar (70–90%), vermelho suave acima de 105%. */
export function ringStatus(value: number, target: number | null | undefined): RingStatus {
  const t = Number(target ?? 0);
  if (!t) return "empty";
  const pct = (value / t) * 100;
  if (pct > 105) return "over";
  if (pct >= 90) return "ok";
  if (pct >= 70) return "near";
  return "low";
}

export type AdjustItem = { id: string; grams: number; kcal: number; carbs: number; protein: number; fat: number };
export type AdjustRule = "carbs" | "fat" | "proportional";
export type AdjustMode = "kcal" | "carbs" | "protein" | "fat";

/** Macro dominante (em kcal) por 100 g. */
export function dominant(f: Pick<AdjustItem, "carbs" | "protein" | "fat">): "carbs" | "protein" | "fat" {
  const c = f.carbs * 4, p = f.protein * 4, g = f.fat * 9;
  if (c >= p && c >= g) return "carbs";
  return g >= p ? "fat" : "protein";
}

export function deltaKcal(mode: AdjustMode, amount: number): number {
  if (mode === "kcal") return amount;
  return amount * (mode === "fat" ? 9 : 4);
}

export type EquivalentFood = Pick<AdjustItem, "kcal" | "carbs" | "protein" | "fat">;
export type FoodEquivalence = { macro: "carbs" | "protein" | "fat"; grams: number };

/** Mantém a quantidade do macro predominante do alimento original ao escolher um substituto. */
export function equivalentByDominantMacro(original: EquivalentFood, originalGrams: number, replacement: EquivalentFood): FoodEquivalence | null {
  if (!(originalGrams > 0)) return null;
  const macro = dominant(original);
  const target = Number(original[macro]) * originalGrams / 100;
  const per100 = Number(replacement[macro]);
  if (!(target > 0) || !(per100 > 0)) return null;
  return { macro, grams: Math.round((target / per100 * 100) * 10) / 10 };
}

/**
 * Calcula novas gramagens. Ajuste em gramas de macro sempre usa os alimentos daquele macro;
 * ajuste em kcal usa a regra escolhida. Retorna null se nenhum alimento for elegível.
 */
export function computeAdjustment(items: AdjustItem[], mode: AdjustMode, amount: number, rule: AdjustRule) {
  const target: AdjustRule | "protein" = mode === "kcal" ? rule : mode;
  const eligible = items.filter((i) => i.grams > 0 && (target === "proportional" || dominant(i) === target));
  const baseKcal = eligible.reduce((s, i) => s + (i.kcal * i.grams) / 100, 0);
  if (!eligible.length || baseKcal <= 0) return null;
  const factor = Math.max(0, 1 + deltaKcal(mode, amount) / baseKcal);
  const ids = new Set(eligible.map((i) => i.id));
  return items.map((i) => ({ id: i.id, before: i.grams, after: ids.has(i.id) ? Math.round(i.grams * factor) : i.grams }))
    .filter((c) => c.after !== c.before);
}
