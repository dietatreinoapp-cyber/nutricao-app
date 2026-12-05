import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { patientsQuery } from "./profissional.index";
import { Diets } from "./profissional.dietas";
import { DayPicker } from "@/components/DayPicker";
import { parsePlanNumber, vetWithoutActivity } from "@/lib/diary";
import { STRATEGIES, fmt } from "@/lib/nutrition";
import { CONDUCT_RULES, conductCalorieAdjustment, cycleMacros, resizeCycleCarbs, DEFAULT_DIET_COUNT, isValidDietCount, NUTRITIONAL_STATUSES, remainingCarbs, type NutritionalStatus } from "@/lib/calculation-strategy";
import {
  ACTIVITY_FACTORS, FORMULA_LABEL, type Formula, type Sex, adjustedWeight, alerts, bmi, geb, idealWeight,
  isObese, macroKcal, pickFormula, proteinWeight, patientCalculationData,
} from "@/lib/nutrition-engine";

export const Route = createFileRoute("/_authenticated/profissional/calculo")({
  head: () => ({ meta: [
    { title: "Montagem de dietas — Caio Correa" },
    { name: "description", content: "Calcule gasto energético, macronutrientes e estratégia alimentar dos pacientes." },
    { property: "og:title", content: "Montagem de dietas — Caio Correa" },
    { property: "og:description", content: "Defina metas nutricionais e a estratégia do plano alimentar." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  validateSearch: (s: Record<string, unknown>): { patientId?: string | undefined; step?: number | undefined } => ({
    patientId: typeof s["patientId"] === "string" ? s["patientId"] : undefined,
    step: s["step"] != null && Number.isInteger(Number(s["step"])) ? Number(s["step"]) : undefined,
  }),
  component: Engine,
});

const STEPS = ["Gasto energético", "Estratégia", "Macronutrientes", "Criação de dietas"];

function Engine() {
  const qc = useQueryClient();
  const { data: patients = [] } = useQuery(patientsQuery);
  const search = Route.useSearch();
  const [step, setStep] = useState(search.step != null && search.step >= 0 && search.step <= 3 ? search.step : 0);
  const [pid, setPid] = useState(search.patientId ?? "");
  const [d, setD] = useState({ sex: "M" as Sex, weight: "", height: "", age: "", bf: "", activity: "moderado" });
  const [useCorrected, setUseCorrected] = useState(false);
  const [formula, setFormula] = useState<Formula>("harris");
  const [adjust, setAdjust] = useState("0");
  const [m, setM] = useState({ protPerKg: "2", fatPerKg: "0.8", carbs: "", fiber: "", name: "" });
  const strategy = STRATEGIES[0] ?? "";
  const [nutritionalStatus, setNutritionalStatus] = useState<NutritionalStatus | "">("");
  const [conductSuggestion, setConductSuggestion] = useState(false);
  const conductRule = nutritionalStatus ? CONDUCT_RULES[nutritionalStatus] : null;

  function applyConduct(status: NutritionalStatus) {
    const rule = CONDUCT_RULES[status];
    setConductSuggestion(true);
    setAdjust("0");
    setM((previous) => ({ ...previous, protPerKg: String(rule.proteinPerKg), fatPerKg: String(rule.fatPerKg), fiber: String(rule.fiber), carbs: "" }));
  }
  const [dietCountChoice, setDietCountChoice] = useState(String(DEFAULT_DIET_COUNT));
  const [customDietCount, setCustomDietCount] = useState("8");
  const dietCount = Number(dietCountChoice === "custom" ? customDietCount : dietCountChoice);
  const [cycleCarbs, setCycleCarbs] = useState<string[]>([]);
  const multipleDiets = isValidDietCount(dietCount) && dietCount > 1;
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);

  useEffect(() => {
    const p = patients.find((x) => x.id === pid);
    if (!p) return;
    setD(patientCalculationData(p));
  }, [pid, patients]);

  const w = Number(d.weight), h = Number(d.height), a = Number(d.age), bf = d.bf ? Number(d.bf) : null;
  const valid = w > 0 && h > 0 && a > 0;
  const suggested = valid ? pickFormula({ weight: w, height: h, bf }) : "harris";
  useEffect(() => { setFormula(suggested); }, [suggested]);

  const obese = valid && isObese(w, h);
  const basal = valid ? geb(formula, { sex: d.sex, weight: w, height: h, age: a, bf }) : 0;
  const factor = ACTIVITY_FACTORS[d.activity]?.factor ?? 1.2;
  const get = basal * factor;
  const parsedAdjustment = parsePlanNumber(adjust, "kcal");
  const calorieAdjustment = conductSuggestion && nutritionalStatus ? conductCalorieAdjustment(get, nutritionalStatus) : parsedAdjustment ?? 0;
  const target = get + calorieAdjustment;

  const correctedW = valid ? adjustedWeight(w, h) : 0;
  const mw = useCorrected && valid ? correctedW : w;
  const pw = valid ? (useCorrected ? correctedW : proteinWeight(w, h)) : 0;
  const prot = pw * Number(m.protPerKg || 0);
  const fat = mw * Number(m.fatPerKg || 0);
  const autoCarbs = remainingCarbs(target, prot, fat);
  const carbs = !conductSuggestion && m.carbs ? Number(m.carbs) : autoCarbs;
  const fiber = m.fiber ? Number(m.fiber) : Math.ceil((target / 1000) * 14);
  const total = macroKcal(carbs, prot, fat);
  const cycle = cycleMacros(resizeCycleCarbs(cycleCarbs, dietCount, carbs).map(value => Number(value || 0)), prot, fat);

  function selectDietCount(choice: string, custom = customDietCount) {
    setDietCountChoice(choice);
    const count = Number(choice === "custom" ? custom : choice);
    if (!isValidDietCount(count)) return;
    setCycleCarbs(previous => resizeCycleCarbs(previous, count, carbs));
    if (count > 1) setStep(2);
  }
  const warn = useMemo(() => alerts({ fat, fiber, kcal: total, weight: mw }), [fat, fiber, total, mw]);
  const fatAlert = warn.find((x) => x.level === "danger");

  async function save() {
    if (!pid) { toast.error("Selecione o paciente"); return; }
    if (!valid || (!conductSuggestion && parsedAdjustment == null)) { toast.error("Confira as medidas e o ajuste calórico."); return; }
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { toast.error("Entre na sua conta para criar o plano"); return; }
    const dietsToSave = multipleDiets ? cycle : [{ carbs, protein: prot, fat, kcal: total }];
    const { error } = await supabase.from("diets").insert(dietsToSave.map((diet, index) => ({
      professional_id: u.user.id, patient_id: pid, name: `${m.name || "Plano calculado"}${multipleDiets ? ` — Dieta ${index + 1}` : ""}`,
      target_kcal: Math.round(diet.kcal), target_carbs: Math.round(diet.carbs), target_protein: Math.round(diet.protein),
      target_fat: Math.round(diet.fat), target_fiber: Math.round(fiber),
      strategy, days_of_week: days,
      geb_kcal: Math.round(basal), calorie_adjustment_kcal: Math.round(calorieAdjustment), patient_weight_kg: Math.round(mw * 10) / 10, weight_corrected: useCorrected && valid,
      notes: `${FORMULA_LABEL[formula]} · GEB ${Math.round(basal)} · FA ${factor} · GET ${Math.round(get)}`,
    })));
    if (error) { toast.error(error.message); return; }
    toast.success(multipleDiets ? `${dietCount} dietas criadas com as metas calculadas` : "Plano criado com as metas calculadas");
    qc.invalidateQueries({ queryKey: ["diets"] });
    setStep(3);
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs uppercase tracking-[0.3em] text-accent">Assistente</p>
        <h1 className="text-3xl font-bold">Montagem de dietas</h1>
      </div>
      <ol className="flex flex-wrap gap-2">
        {STEPS.map((s, i) => (
          <li key={s}>
            <Button type="button" variant={i === step ? "default" : "outline"} disabled={i > 0 && i < 3 && !valid} onClick={() => setStep(i)}
              aria-current={i === step ? "step" : undefined}>
              {i + 1}. {s}
            </Button>
          </li>
        ))}
      </ol>

      <div className="grid min-w-0 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 rounded-xl border bg-card p-6 lg:col-span-2">
          {step === 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Paciente" span>
                <Select value={pid} onValueChange={setPid}>
                  <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>{patients.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Sexo">
                <Select value={d.sex} onValueChange={(v) => setD({ ...d, sex: v as Sex })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="M">Masculino</SelectItem><SelectItem value="F">Feminino</SelectItem></SelectContent>
                </Select>
              </Field>
              <Field label="Idade"><Input type="number" value={d.age} onChange={(e) => setD({ ...d, age: e.target.value })} /></Field>
              <Field label="Peso (kg)"><Input type="number" step="any" value={d.weight} onChange={(e) => setD({ ...d, weight: e.target.value })} /></Field>
              <Field label="Altura (cm)"><Input type="number" step="any" value={d.height} onChange={(e) => setD({ ...d, height: e.target.value })} /></Field>
              <Field label="BF % (opcional)"><Input type="number" step="any" value={d.bf} onChange={(e) => setD({ ...d, bf: e.target.value })} /></Field>
              <Field label="Fator de atividade">
                <Select value={d.activity} onValueChange={(v) => setD({ ...d, activity: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(ACTIVITY_FACTORS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label} ({v.factor})</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Fórmula do GEB">
                <Select value={formula} onValueChange={(v) => setFormula(v as Formula)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{(Object.keys(FORMULA_LABEL) as Formula[]).map((k) => <SelectItem key={k} value={k} disabled={k === "katch" && !bf}>{FORMULA_LABEL[k]}{k === suggested ? " (sugerida)" : ""}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              {valid && (
                <p className="text-sm text-muted-foreground sm:col-span-2">
                  IMC {fmt(bmi(w, h), 1)} {obese && <Badge variant="secondary" className="ml-1">Obesidade</Badge>} ·{" "}
                  {bf ? "BF informado → Katch-McArdle" : obese ? "Obeso → Mifflin-St Jeor" : "Padrão → Harris-Benedict"}
                </p>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-4 sm:grid-cols-2">
              {valid && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border p-4 text-sm sm:col-span-2">
                  <label className="flex cursor-pointer items-center gap-2 font-medium">
                    <input type="checkbox" className="h-4 w-4 accent-primary" checked={useCorrected} onChange={(e) => setUseCorrected(e.target.checked)} />
                    Peso corrigido
                  </label>
                  <span className="text-muted-foreground">
                    ({fmt(w, 1)} − {fmt(idealWeight(h), 1)}) × 0,25 + {fmt(idealWeight(h), 1)} = <strong className="text-foreground">{fmt(correctedW, 1)} kg</strong>
                  </span>
                  {useCorrected && <Badge>Peso corrigido</Badge>}
                </div>
              )}
              {obese && (
                <div className="rounded-lg border bg-secondary p-4 text-sm sm:col-span-2">
                  <strong>Peso ajustado (obesidade):</strong> Peso ideal {fmt(idealWeight(h), 1)} kg + (({fmt(w, 1)} − {fmt(idealWeight(h), 1)}) × 0,25) ={" "}
                  <strong>{fmt(adjustedWeight(w, h), 1)} kg</strong> — usado no cálculo da proteína.
                </div>
              )}
              <Field label={`Proteína (g/kg de ${useCorrected ? "peso corrigido" : obese ? "peso ajustado" : "peso atual"})`}>
                <Input type="number" step="0.1" value={m.protPerKg} onChange={(e) => setM({ ...m, protPerKg: e.target.value })} />
              </Field>
              <Field label={`Gordura (g/kg de ${useCorrected ? "peso corrigido" : "peso atual"})`}>
                <Input type="number" step="0.1" value={m.fatPerKg} onChange={(e) => setM({ ...m, fatPerKg: e.target.value })}
                  className={fatAlert ? "border-destructive" : ""} />
              </Field>
              <p className="text-sm sm:col-span-2">Proteína: <strong>{fmt(prot)} g</strong> · Gordura: <strong>{fmt(fat)} g</strong></p>
              {!multipleDiets && <Field label={`Carboidratos (g) — automático: ${fmt(autoCarbs)} g`}>
                <Input type="number" placeholder={String(Math.round(autoCarbs))} value={conductSuggestion ? String(Number(autoCarbs.toFixed(2))) : m.carbs} readOnly={conductSuggestion} onChange={(e) => setM({ ...m, carbs: e.target.value })} />
              </Field>}
              <Field label="Fibras (g)">
                <Input type="number" placeholder={String(fiber)} value={m.fiber} onChange={(e) => setM({ ...m, fiber: e.target.value })} />
              </Field>
              {multipleDiets && <div className="min-w-0 overflow-x-auto sm:col-span-2">
                <div className="flex gap-4 pb-2">
                  {cycle.map((diet, index) => <section key={index} aria-label={`Dieta ${index + 1}`} className="min-w-56 flex-1 space-y-4 rounded-lg border p-4">
                    <h2 className="font-bold">Dieta {index + 1}</h2>
                    <Row k="Proteína" v={`${fmt(diet.protein)} g`} />
                    <Row k="Gordura" v={`${fmt(diet.fat)} g`} />
                    <div className="space-y-1.5">
                      <Label htmlFor={`cycle-carbs-${index}`}>Carboidratos (g)</Label>
                      <Input id={`cycle-carbs-${index}`} aria-label={`Carboidratos da dieta ${index + 1}`} type="number" min={0} step="any" value={cycleCarbs[index] ?? String(Number(carbs.toFixed(2)))} onChange={(e) => {
                        const value = e.target.value;
                        setCycleCarbs(previous => resizeCycleCarbs(previous, dietCount, carbs).map((item, i) => i === index ? value : item));
                      }} />
                    </div>
                    <Row k="Fibras" v={`${fmt(fiber)} g`} />
                    <hr />
                    <Row k="Total dos macros" v={`${fmt(diet.kcal)} kcal`} />
                    {alerts({ fat: diet.fat, fiber, kcal: diet.kcal, weight: mw }).map(alert => <p key={alert.text} role="alert" className={alert.level === "danger" ? "text-sm text-destructive" : "text-sm text-accent"}>{alert.text}</p>)}
                  </section>)}
                </div>
              </div>}
            </div>
          )}

          {step === 1 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Estado nutricional" span>
                <Select value={nutritionalStatus} onValueChange={(value) => {
                  const status = NUTRITIONAL_STATUSES.find((item) => item === value);
                  if (!status) return;
                  setNutritionalStatus(status);
                  if (conductSuggestion) applyConduct(status);
                }}>
                  <SelectTrigger aria-label="Estado nutricional"><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>{NUTRITIONAL_STATUSES.map((status) => <SelectItem key={status} value={status}>{status}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Sugestão de conduta (opcional)" span>
                <Select value={conductSuggestion ? "apply" : "manual"} disabled={!nutritionalStatus} onValueChange={(value) => {
                  if (value === "apply" && nutritionalStatus) applyConduct(nutritionalStatus);
                  else { setConductSuggestion(false); setAdjust(String(calorieAdjustment)); }
                }}>
                  <SelectTrigger aria-label="Sugestão de conduta"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual">Sem sugestão automática</SelectItem>
                    <SelectItem value="apply">Aplicar conduta sugerida</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Ajuste calórico (kcal, ex.: -500 ou +300)" span>
                <Input aria-label="Ajuste calórico" inputMode="decimal" value={conductSuggestion ? String(Number(calorieAdjustment.toFixed(2))) : adjust} aria-invalid={!conductSuggestion && parsedAdjustment == null} onChange={(e) => { setConductSuggestion(false); setAdjust(e.target.value); }} />
              </Field>
              {conductSuggestion && conductRule && <div className="space-y-2 border-l-2 border-primary pl-3 text-sm sm:col-span-2" role="status">
                <p className="font-medium">{conductRule.label} · {conductRule.caloriePercent}% do GET · Proteína {fmt(conductRule.proteinPerKg, 1)} g/kg · Gordura {fmt(conductRule.fatPerKg, 1)} g/kg · Fibras {conductRule.fiber} g/dia</p>
                <p className="text-muted-foreground">{conductRule.summary}</p>
              </div>}
              <fieldset className="min-w-0 space-y-1.5 sm:col-span-2">
                <legend className="mb-2 text-sm font-medium">Ciclo de carboidratos</legend>
                <Label>Quantas dietas esse plano terá?</Label>
                <Select value={dietCountChoice} onValueChange={(value) => selectDietCount(value)}>
                  <SelectTrigger aria-label="Quantas dietas esse plano terá?"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5, 6, 7].map((count) => <SelectItem key={count} value={String(count)}>{count === 1 ? "1x dieta" : `${count} dietas`}</SelectItem>)}
                    <SelectItem value="custom">Outra quantidade</SelectItem>
                  </SelectContent>
                </Select>
                {dietCountChoice === "custom" && <Input aria-label="Quantidade de dietas" type="number" min={1} step={1} value={customDietCount} onChange={(e) => setCustomDietCount(e.target.value)} onBlur={() => selectDietCount("custom")} aria-invalid={!isValidDietCount(dietCount)} />}
              </fieldset>
              <Field label="Dias da semana em que este plano será usado" span>
                <DayPicker value={days} onChange={setDays} />
              </Field>
              <Field label="Nome do plano" span><Input value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} placeholder="Ex.: Hipertrofia — fase 1" /></Field>
            </div>
          )}

          {step === 3 && <Diets initialPatientId={pid} />}

          {!multipleDiets && warn.length > 0 && step > 0 && step < 3 && (
            <div className="space-y-2">
              {warn.map((x) => (
                <div key={x.text} className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${x.level === "danger" ? "border-destructive bg-destructive/10 text-destructive" : "border-accent bg-accent/10"}`}>
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {x.text}
                </div>
              ))}
            </div>
          )}
          {!multipleDiets && valid && prot * 4 + fat * 9 > target && <p role="alert" className="text-sm text-destructive">Proteína e gordura ultrapassam a meta calórica; não é possível fechar as calorias com carboidratos. Revise os valores.</p>}

          <div className="flex justify-between pt-2">
            <Button variant="outline" disabled={step === 0} onClick={() => setStep(step - 1)}>Voltar</Button>
            {step < 2
              ? <Button disabled={!valid} onClick={() => setStep(step + 1)}>Próximo</Button>
              : step === 2
                ? <Button disabled={!isValidDietCount(dietCount)} onClick={save}>Criar plano com estas metas</Button>
                : null}
          </div>
        </div>

        <aside className="space-y-3 rounded-xl border bg-card p-6 text-sm">
          <h3 className="font-bold">Resumo</h3>
          <Row k="Peso" v={`${fmt(mw, 1)} kg`} />
          <Row k={`GEB (${FORMULA_LABEL[formula]})`} v={`${fmt(basal)} kcal`} />
          <Row k="Ajuste calórico" v={`${fmt(calorieAdjustment)} kcal`} />
          <Row k="VET sem atividade" v={`${fmt(vetWithoutActivity(basal, calorieAdjustment) ?? 0)} kcal`} />
          <Row k={`GET (× ${factor})`} v={`${fmt(get)} kcal`} />
          <Row k="Meta calórica" v={`${fmt(target)} kcal`} />
          <hr />
          <Row k="Proteína" v={`${fmt(prot)} g (${fmt(mw ? prot / mw : 0, 1)} g/kg)`} />
          <Row k="Gordura" v={`${fmt(fat)} g (${fmt(mw ? fat / mw : 0, 2)} g/kg)`} />
          {!multipleDiets && <Row k="Carboidratos" v={`${fmt(carbs)} g (${fmt(mw ? carbs / mw : 0, 2)} g/kg)`} />}
          <Row k="Fibras" v={`${fmt(fiber)} g`} />
          {!multipleDiets && total > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="flex h-2 overflow-hidden rounded-full bg-muted">
                <div className="bg-accent" style={{ width: `${(carbs * 4 / total) * 100}%` }} />
                <div className="bg-primary" style={{ width: `${(prot * 4 / total) * 100}%` }} />
                <div className="bg-foreground/60" style={{ width: `${(fat * 9 / total) * 100}%` }} />
              </div>
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-accent" />C {fmt((carbs * 4 / total) * 100)}%</span>
                <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-primary" />P {fmt((prot * 4 / total) * 100)}%</span>
                <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-foreground/60" />G {fmt((fat * 9 / total) * 100)}%</span>
              </div>
            </div>
          )}
          {multipleDiets ? cycle.map((diet, index) => <div key={index} className="space-y-2 border-t pt-3">
            <h4 className="font-bold">Dieta {index + 1}</h4>
            <Row k="Carboidratos" v={`${fmt(diet.carbs)} g (${fmt(mw ? diet.carbs / mw : 0, 2)} g/kg)`} />
            <Row k="Total dos macros" v={`${fmt(diet.kcal)} kcal`} />
          </div>) : <Row k="Total dos macros" v={`${fmt(total)} kcal`} />}
        </aside>
      </div>
    </div>
  );
}

function Field({ label, span, children }: { label: string; span?: boolean; children: React.ReactNode }) {
  return <div className={`space-y-1.5 ${span ? "sm:col-span-2" : ""}`}><Label>{label}</Label>{children}</div>;
}
function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-2"><span className="text-muted-foreground">{k}</span><span className="font-medium">{v}</span></div>;
}

