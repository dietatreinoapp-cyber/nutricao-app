// Apps parceiros abertos em nova aba / embed pelo ambiente do paciente.
const DEFAULT_TRAINING_DIARY_URL = "https://treino.dietaetreino.app.br";

function resolveTrainingDiaryUrl(): string {
  const raw =
    (typeof import.meta !== "undefined" && import.meta.env?.["VITE_TRAINING_DIARY_URL"]) ||
    (typeof process !== "undefined" ? process.env["TRAINING_DIARY_URL"] || process.env["VITE_TRAINING_DIARY_URL"] : undefined) ||
    DEFAULT_TRAINING_DIARY_URL;
  return String(raw).trim().replace(/\/+$/, "") || DEFAULT_TRAINING_DIARY_URL;
}

export const TRAINING_DIARY_URL = resolveTrainingDiaryUrl();
export const TRAINING_DIARY_LABEL = "Treino";

const DEFAULT_NUTRITION_APP_URL = "https://dietaetreino.app.br";

/** Origem do app de nutrição (para o treino saber para onde voltar no embed). */
export function resolveNutritionAppOrigin(): string {
  if (typeof window !== "undefined" && window.location?.origin) return window.location.origin;
  const raw =
    (typeof import.meta !== "undefined" && import.meta.env?.["VITE_NUTRITION_APP_URL"]) ||
    (typeof process !== "undefined" ? process.env["NUTRITION_APP_URL"] || process.env["VITE_NUTRITION_APP_URL"] : undefined);
  const trimmed = raw ? String(raw).trim().replace(/\/+$/, "") : "";
  return trimmed || DEFAULT_NUTRITION_APP_URL;
}
