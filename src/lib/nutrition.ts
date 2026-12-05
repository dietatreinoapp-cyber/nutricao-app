export type Macros = { kcal: number; carbs: number; protein: number; fat: number; fiber: number };

export const emptyMacros = (): Macros => ({ kcal: 0, carbs: 0, protein: 0, fat: 0, fiber: 0 });

/** Macros of a food (values per 100g) for a given amount in grams. */
export function macrosFor(food: Macros, grams: number): Macros {
  const f = grams / 100;
  return {
    kcal: Number(food.kcal) * f,
    carbs: Number(food.carbs) * f,
    protein: Number(food.protein) * f,
    fat: Number(food.fat) * f,
    fiber: Number(food.fiber) * f,
  };
}

export function sumMacros(list: Macros[]): Macros {
  return list.reduce(
    (a, m) => ({
      kcal: a.kcal + m.kcal,
      carbs: a.carbs + m.carbs,
      protein: a.protein + m.protein,
      fat: a.fat + m.fat,
      fiber: a.fiber + m.fiber,
    }),
    emptyMacros(),
  );
}

export const ACTIVITY_LEVELS = [
  { value: "sedentario", label: "Sedentário" },
  { value: "leve", label: "Levemente ativo" },
  { value: "moderado", label: "Moderadamente ativo" },
  { value: "intenso", label: "Muito ativo" },
  { value: "atleta", label: "Atleta" },
];

export const fmt = (n: number, d = 0) => Number(n || 0).toLocaleString("pt-BR", { maximumFractionDigits: d });

/** Age in full years from a birth date (YYYY-MM-DD), at the given reference date. */
export function ageFrom(birth: string | null | undefined, now: Date = new Date()): number | null {
  if (!birth) return null;
  const [y, m, d] = birth.split("-").map(Number);
  if (!y || !m || !d) return null;
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
  return age;
}

export const WEEKDAYS = [
  { value: 1, short: "Seg" }, { value: 2, short: "Ter" }, { value: 3, short: "Qua" }, { value: 4, short: "Qui" },
  { value: 5, short: "Sex" }, { value: 6, short: "Sáb" }, { value: 0, short: "Dom" },
];

export const STRATEGIES = [
  "Dieta padrão (manutenção)",
  "Déficit calórico (emagrecimento)",
  "Superávit calórico (hipertrofia)",
  "Ciclo de carboidratos — dia de treino",
  "Ciclo de carboidratos — dia sem treino",
  "Low carb",
  "Cetogênica",
  "Jejum intermitente",
];

/** Foods ordered by most recently used first; never-used foods follow alphabetically. */
export function sortByRecent<T extends { id: string; name: string }>(foods: T[], usedIdsNewestFirst: string[]): T[] {
  const rank = new Map<string, number>();
  usedIdsNewestFirst.forEach((id, i) => { if (!rank.has(id)) rank.set(id, i); });
  return [...foods].sort((a, b) => {
    const ra = rank.get(a.id), rb = rank.get(b.id);
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return a.name.localeCompare(b.name, "pt-BR");
  });
}
