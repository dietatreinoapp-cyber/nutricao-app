// Apps parceiros abertos em nova aba / embed pelo ambiente do paciente.
export const DEFAULT_TRAINING_DIARY_URL = "https://treino.dietaetreino.app.br";

const LOCAL_APP_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

function isLocalAppHostname(hostname: string): boolean {
  return LOCAL_APP_HOSTNAMES.has(hostname.trim().toLowerCase());
}

/** Garante URL absoluta para embed/API; env sem scheme vira https://. */
function normalizePartnerHttpUrl(raw: string): string {
  const trimmed = String(raw).trim().replace(/\/+$/, "");
  if (!trimmed) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function trainingTargetLooksLocal(url: string): boolean {
  try {
    return isLocalAppHostname(new URL(url).hostname);
  } catch {
    return /localhost|127\.0\.0\.1/i.test(url);
  }
}

function isNonLocalDeployment(): boolean {
  if (typeof window !== "undefined" && window.location?.hostname) {
    return !isLocalAppHostname(window.location.hostname);
  }
  if (typeof import.meta !== "undefined" && import.meta.env?.PROD) return true;
  if (typeof process !== "undefined" && process.env.NODE_ENV === "production") return true;
  return false;
}

/** Resolve a URL do app de treino; em deploy não-local, ignora env apontando para localhost. */
export function pickTrainingDiaryUrl(
  raw: string | undefined,
  options: { nonLocalDeployment?: boolean } = {},
): string {
  const trimmed = String(raw ?? "").trim().replace(/\/+$/, "");
  const resolved = trimmed ? normalizePartnerHttpUrl(trimmed) : DEFAULT_TRAINING_DIARY_URL;
  const nonLocal = options.nonLocalDeployment ?? isNonLocalDeployment();
  if (nonLocal && trainingTargetLooksLocal(resolved)) return DEFAULT_TRAINING_DIARY_URL;
  return resolved;
}

function resolveTrainingDiaryUrl(): string {
  const raw =
    (typeof import.meta !== "undefined" && import.meta.env?.["VITE_TRAINING_DIARY_URL"]) ||
    (typeof process !== "undefined" ? process.env["TRAINING_DIARY_URL"] || process.env["VITE_TRAINING_DIARY_URL"] : undefined) ||
    undefined;
  return pickTrainingDiaryUrl(raw);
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
  return trimmed ? normalizePartnerHttpUrl(trimmed) : DEFAULT_NUTRITION_APP_URL;
}
