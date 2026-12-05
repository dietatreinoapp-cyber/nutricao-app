import type { Macros } from "./nutrition";

export type MainMacro = "carbs" | "protein" | "fat";
export const MAIN_MACRO_LABEL: Record<MainMacro, string> = { carbs: "Carboidrato", protein: "Proteína", fat: "Gordura" };

/** Macro with the largest kcal contribution (carb/prot 4 kcal/g, fat 9 kcal/g). */
export function mainMacro(f: Pick<Macros, "carbs" | "protein" | "fat">): MainMacro {
  const c = Number(f.carbs) * 4, p = Number(f.protein) * 4, g = Number(f.fat) * 9;
  if (p >= c && p >= g) return "protein";
  if (g >= c) return "fat";
  return "carbs";
}

/** Grams of a substitute (kcal per 100g) that match the given kcal. */
export const equivalentGrams = (kcalTarget: number, kcalPer100: number) =>
  kcalPer100 > 0 ? (kcalTarget / kcalPer100) * 100 : 0;

export const CATEGORIES = ["Açougue e peixaria", "Hortifrúti", "Laticínios e ovos", "Mercearia", "Outros"] as const;
export type Category = (typeof CATEGORIES)[number];

const RULES: [Category, string[]][] = [
  ["Açougue e peixaria", ["frango", "carne", "patinho", "alcatra", "músculo", "musculo", "file", "filé", "peixe", "tilápia", "tilapia", "salmão", "salmao", "atum", "sardinha", "porco", "lombo", "peru", "camarão", "camarao", "bovin", "coxa", "peito"]],
  ["Laticínios e ovos", ["ovo", "leite", "queijo", "iogurte", "requeijão", "requeijao", "whey", "ricota", "manteiga", "cottage"]],
  ["Hortifrúti", ["banana", "maçã", "maca", "laranja", "mamão", "mamao", "morango", "abacate", "uva", "manga", "abacaxi", "melão", "melancia", "kiwi", "pera", "alface", "tomate", "cenoura", "brócolis", "brocolis", "batata", "mandioca", "aipim", "inhame", "abóbora", "abobora", "cebola", "alho", "pepino", "espinafre", "couve", "beterraba", "abobrinha", "chuchu", "fruta", "legume", "verdura", "rúcula", "rucula"]],
  ["Mercearia", ["arroz", "feijão", "feijao", "aveia", "pão", "pao", "macarrão", "macarrao", "massa", "azeite", "óleo", "oleo", "granola", "tapioca", "cuscuz", "farinha", "lentilha", "grão", "grao", "castanha", "amendoim", "pasta", "mel", "açúcar", "acucar", "quinoa", "milho", "chia", "linhaça"]],
];

export function categorize(name: string): Category {
  const n = name.toLowerCase();
  for (const [cat, words] of RULES) if (words.some((w) => n.includes(w))) return cat;
  return "Outros";
}
