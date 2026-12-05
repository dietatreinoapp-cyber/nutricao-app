// Apps parceiros abertos em nova aba / embed pelo ambiente do paciente.
const DEFAULT_TRAINING_DIARY_URL = "https://nimble-supa-flow.lovable.app";

function resolveTrainingDiaryUrl(): string {
  const raw =
    (typeof import.meta !== "undefined" && import.meta.env?.["VITE_TRAINING_DIARY_URL"]) ||
    (typeof process !== "undefined" ? process.env["TRAINING_DIARY_URL"] || process.env["VITE_TRAINING_DIARY_URL"] : undefined) ||
    DEFAULT_TRAINING_DIARY_URL;
  return String(raw).trim().replace(/\/+$/, "") || DEFAULT_TRAINING_DIARY_URL;
}

export const TRAINING_DIARY_URL = resolveTrainingDiaryUrl();
export const TRAINING_DIARY_LABEL = "Treino";
