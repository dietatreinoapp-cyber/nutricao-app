export const NUTRITIONAL_STATUSES = ["Eutrófico", "Sobrepeso", "Obeso", "Falso magro", "Avançado"] as const;
export const DEFAULT_DIET_COUNT = 1;
export type NutritionalStatus = typeof NUTRITIONAL_STATUSES[number];

export const CONDUCT_RULES: Record<NutritionalStatus, {
  caloriePercent: number; proteinPerKg: number; fatPerKg: number; fiber: number; label: string; summary: string;
}> = {
  "Eutrófico": { caloriePercent: 0, proteinPerKg: 2, fatPerKg: 1, fiber: 30, label: "Manutenção",
    summary: "Sugestão: comece na manutenção ou superávit/déficit dependendo do objetivo principal" },
  "Sobrepeso": { caloriePercent: -20, proteinPerKg: 2, fatPerKg: 0.8, fiber: 35, label: "Déficit",
    summary: "Sugestão: Comece com déficit com -20%, se o peso estagnar, aumente o déficit gradualmente até 25% ou insira refeeds curtos e mantenha as calorias fixas por 4 a 8 semanas antes de realizar qualquer ajuste" },
"Obeso": { caloriePercent: -25, proteinPerKg: 1.8, fatPerKg: 0.7, fiber: 40, label: "Déficit",
    summary: "Sugestão: Comece com déficit de -25% (ou até mais, pode ser mais agressivo inicialmente). Se o peso estagnar, aumente levemente o déficit (até 35%) ou adicione pausas na dieta (diet breaks em manutenção por 1–2 semanas) para aliviar a fadiga metabólica. Mantenha as calorias fixas por 8 a 12 semanas antes de reavaliar" },
  "Falso magro": { caloriePercent: -20, proteinPerKg: 2.2, fatPerKg: 0.8, fiber: 30, label: "Manutenção",
    summary: "Sugestão: Fase 1: déficit de 0 a 20%, Fase 2: ~manutenção, Fase 3: superávit opcional de 10 a 25%" },
  "Avançado": { caloriePercent: 0, proteinPerKg: 2, fatPerKg: 0.8, fiber: 35, label: "Superávit",
    summary: "Sugestão: ligeiramente acima/abaixo da manutenção enquanto ajusta o treino + otimização nutricional" },
};

export function conductCalorieAdjustment(get: number, status: NutritionalStatus): number {
  return get * CONDUCT_RULES[status].caloriePercent / 100;
}

export function remainingCarbs(target: number, protein: number, fat: number): number {
  return Math.max(0, (target - protein * 4 - fat * 9) / 4);
}

export function isValidDietCount(count: number): boolean {
  return Number.isSafeInteger(count) && count >= 1;
}

export function cycleMacros(carbohydrates: readonly number[], protein: number, fat: number) {
  return carbohydrates.map((carbs) => ({ carbs, protein, fat, kcal: carbs * 4 + protein * 4 + fat * 9 }));
}

export function resizeCycleCarbs(previous: readonly string[], count: number, initialCarbs: number): string[] {
  if (!isValidDietCount(count)) return [...previous];
  return Array.from({ length: count }, (_, index) => previous[index] ?? String(Number(initialCarbs.toFixed(2))));
}