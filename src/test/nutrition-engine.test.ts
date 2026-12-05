import { describe, it, expect } from "vitest";
import { pickFormula, harrisBenedict, mifflin, katchMcArdle, adjustedWeight, idealWeight, alerts, ACTIVITY_FACTORS, patientCalculationData } from "@/lib/nutrition-engine";

describe("motor de cálculo", () => {
  it("usa Katch-McArdle quando BF informado", () => expect(pickFormula({ weight: 120, height: 175, bf: 30 })).toBe("katch"));
  it("usa Mifflin para obeso sem BF", () => expect(pickFormula({ weight: 120, height: 175 })).toBe("mifflin"));
  it("usa Harris-Benedict por padrão", () => expect(pickFormula({ weight: 70, height: 175 })).toBe("harris"));
  it("Harris homem", () => expect(harrisBenedict("M", 70, 175, 30)).toBeCloseTo(66.5 + 962.5 + 875.525 - 202.5));
  it("Mifflin mulher", () => expect(mifflin("F", 60, 165, 30)).toBe(600 + 1031.25 - 150 - 161));
  it("Katch-McArdle", () => expect(katchMcArdle(80, 20)).toBeCloseTo(370 + 21.6 * 64));
  it("fatores de atividade 1.2 a 1.9", () => {
    expect(ACTIVITY_FACTORS["sedentario"]?.factor).toBe(1.2);
    expect(ACTIVITY_FACTORS["atleta"]?.factor).toBe(1.9);
  });
  it("peso ajustado = ideal + (atual - ideal) * 0.25", () => {
    const i = idealWeight(175);
    expect(adjustedWeight(120, 175)).toBeCloseTo(i + (120 - i) * 0.25);
  });
  it("alerta gordura < 0.5 g/kg", () => expect(alerts({ fat: 30, fiber: 50, kcal: 2000, weight: 80 })[0]?.level).toBe("danger"));
  it("sem alerta de gordura em 0.5 g/kg", () => expect(alerts({ fat: 40, fiber: 50, kcal: 2000, weight: 80 })).toHaveLength(0));
  it("alerta fibras < 10g/1000kcal", () => expect(alerts({ fat: 80, fiber: 19, kcal: 2000, weight: 80 })[0]?.level).toBe("warning"));
});

describe("dados cadastrados do paciente no cálculo", () => {
  const patient = { sex: "F", birth_date: "1990-10-20", age: 30, weight_kg: 62.5, height_cm: 165, body_fat_pct: 22, activity_level: "leve" };

  it("carrega sexo e todas as medidas cadastradas", () => {
    expect(patientCalculationData(patient, new Date(2026, 9, 18))).toEqual({
      sex: "F", weight: "62.5", height: "165", age: "35", bf: "22", activity: "leve",
    });
  });

  it("atualiza a idade no aniversário em vez de usar a idade antiga", () => {
    expect(patientCalculationData(patient, new Date(2026, 9, 20)).age).toBe("36");
  });

  it("substitui os dados ao escolher outro paciente sem reaproveitar medidas anteriores", () => {
    expect(patientCalculationData({ ...patient, sex: "M", birth_date: null, age: 42, weight_kg: 80, height_cm: 180, body_fat_pct: null, activity_level: "atleta" })).toEqual({
      sex: "M", weight: "80", height: "180", age: "42", bf: "", activity: "atleta",
    });
  });
});
