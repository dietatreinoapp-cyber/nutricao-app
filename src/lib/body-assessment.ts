export const CIRCUMFERENCES = [
  { key: "altura", label: "Altura (cm)" },
  { key: "braco_dir", label: "Braço direito contraído" },
  { key: "braco_esq", label: "Braço esquerdo contraído" },
  { key: "abdominal", label: "Circunferência abdominal" },
  { key: "quadril", label: "Circunferência do quadril" },
  { key: "coxa_dir", label: "Circunferência da coxa direita" },
  { key: "coxa_esq", label: "Circunferência da coxa esquerda" },
  { key: "panturrilha_esq", label: "Panturrilha esquerda" },
  { key: "panturrilha_dir", label: "Panturrilha direita" },
] as const;

export const SKINFOLDS = [
  { key: "peitoral", label: "Peitoral" },
  { key: "axilar_media", label: "Axilar média" },
  { key: "triceps", label: "Tríceps" },
  { key: "subescapular", label: "Subescapular" },
  { key: "abdominal", label: "Abdominal" },
  { key: "suprailiaca", label: "Suprailíaca" },
  { key: "coxa", label: "Coxa" },
] as const;

/** Pollock 7 dobras (Jackson & Pollock) + Siri. Retorna % de gordura ou null se faltar dado. */
export function pollock7(folds: Record<string, number | undefined>, age: number | null, sex: string | null): number | null {
  if (!age || (sex !== "M" && sex !== "F")) return null;
  const vals = SKINFOLDS.map((s) => Number(folds[s.key]));
  if (vals.some((v) => !v || v <= 0)) return null;
  const sum = vals.reduce((a, b) => a + b, 0);
  const density = sex === "M"
    ? 1.112 - 0.00043499 * sum + 0.00000055 * sum * sum - 0.00028826 * age
    : 1.097 - 0.00046971 * sum + 0.00000056 * sum * sum - 0.00012828 * age;
  return Math.round((495 / density - 450) * 10) / 10;
}
