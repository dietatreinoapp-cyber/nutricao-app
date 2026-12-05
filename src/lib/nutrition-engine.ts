import { ageFrom } from "@/lib/nutrition";

export type Sex = "M" | "F";
export type Formula = "harris" | "mifflin" | "katch";

export const ACTIVITY_FACTORS: Record<string, { label: string; factor: number }> = {
  sedentario: { label: "Sedentário", factor: 1.2 },
  leve: { label: "Levemente ativo", factor: 1.375 },
  moderado: { label: "Moderadamente ativo", factor: 1.55 },
  intenso: { label: "Muito ativo", factor: 1.725 },
  atleta: { label: "Extremamente ativo", factor: 1.9 },
};

/** Load saved patient measurements, deriving current age from birth date when available. */
export function patientCalculationData(patient: {
  sex: string | null;
  birth_date: string | null;
  age: number | null;
  weight_kg: number | null;
  height_cm: number | null;
  body_fat_pct: number | null;
  activity_level: string;
}, now: Date = new Date()) {
  const sex: Sex = patient.sex?.trim().toUpperCase().startsWith("F") ? "F" : "M";
  return {
    sex,
    weight: String(patient.weight_kg ?? ""),
    height: String(patient.height_cm ?? ""),
    age: String(ageFrom(patient.birth_date, now) ?? patient.age ?? ""),
    bf: String(patient.body_fat_pct ?? ""),
    activity: Object.hasOwn(ACTIVITY_FACTORS, patient.activity_level) ? patient.activity_level : "moderado",
  };
}

export const FORMULA_LABEL: Record<Formula, string> = {
  harris: "Harris-Benedict",
  mifflin: "Mifflin-St Jeor",
  katch: "Katch-McArdle",
};

export const bmi = (kg: number, cm: number) => kg / (cm / 100) ** 2;
export const isObese = (kg: number, cm: number) => bmi(kg, cm) >= 30;

export const harrisBenedict = (sex: Sex, kg: number, cm: number, age: number) =>
  sex === "M" ? 66.5 + 13.75 * kg + 5.003 * cm - 6.75 * age : 655.1 + 9.563 * kg + 1.85 * cm - 4.676 * age;

export const mifflin = (sex: Sex, kg: number, cm: number, age: number) =>
  10 * kg + 6.25 * cm - 5 * age + (sex === "M" ? 5 : -161);

export const katchMcArdle = (kg: number, bfPct: number) => 370 + 21.6 * (kg * (1 - bfPct / 100));

/** Default formula: Katch-McArdle if BF informed, Mifflin if obese, otherwise Harris-Benedict. */
export function pickFormula(p: { weight: number; height: number; bf?: number | null }): Formula {
  if (p.bf != null && p.bf > 0) return "katch";
  if (isObese(p.weight, p.height)) return "mifflin";
  return "harris";
}

export function geb(f: Formula, p: { sex: Sex; weight: number; height: number; age: number; bf?: number | null }) {
  if (f === "katch") return katchMcArdle(p.weight, p.bf ?? 0);
  if (f === "mifflin") return mifflin(p.sex, p.weight, p.height, p.age);
  return harrisBenedict(p.sex, p.weight, p.height, p.age);
}

/** Ideal weight at BMI 24.9. */
export const idealWeight = (cm: number) => 24.9 * (cm / 100) ** 2;

export const adjustedWeight = (kg: number, cm: number) => {
  const ideal = idealWeight(cm);
  return ideal + (kg - ideal) * 0.25;
};

/** Weight used for protein: adjusted weight for obese, actual otherwise. */
export const proteinWeight = (kg: number, cm: number) => (isObese(kg, cm) ? adjustedWeight(kg, cm) : kg);

export const macroKcal = (c: number, p: number, f: number) => c * 4 + p * 4 + f * 9;

export function alerts(m: { fat: number; fiber: number; kcal: number; weight: number }) {
  const out: { level: "danger" | "warning"; text: string }[] = [];
  if (m.weight > 0 && m.fat / m.weight < 0.5)
    out.push({ level: "danger", text: `Gordura em ${(m.fat / m.weight).toFixed(2)} g/kg — abaixo de 0,5 g/kg: risco hormonal.` });
  if (m.kcal > 0 && m.fiber < (m.kcal / 1000) * 10)
    out.push({ level: "warning", text: `Fibras abaixo de 10 g a cada 1000 kcal (mínimo ${Math.ceil((m.kcal / 1000) * 10)} g).` });
  return out;
}
