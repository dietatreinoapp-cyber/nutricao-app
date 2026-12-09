import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { deferPatientCheckin } from "@/lib/patient-notifications.functions";
import { checkinSnoozeKey } from "@/lib/patient-notifications";
import { ArrowLeft, Clock } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ACTIVITIES_MET, billableMinutes, workoutKcal } from "@/lib/diary";
import { ADHERENCE_OPTIONS, calendarDateInSaoPaulo, estimatedDailyKcal, isMonday, lastSevenDays, weekStart, type Adherence } from "@/lib/monitoring";
import { MealCheckIn, saveLog, toItems, useDayLogs, type DayMeal } from "@/components/DiaryWidgets";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const br = (d: string) => d.split("-").reverse().join("/");

type Step = "intro" | "peso" | "dieta" | "dieta_dias" | "fome" | "intestino" | "sono" | "treino" | "treino_dias" | "feedback";

const SNOOZE_MS = 6 * 60 * 60 * 1000;
const HUNGER_PERIODS = ["Manhã", "Tarde", "Noite", "Madrugada", "Nenhum período específico"];
const BOWEL_FREQ = ["Todos os dias", "Dia sim, dia não", "A cada 2 dias ou mais"];
const BOWEL_CONS = ["Normal / Saudável (formato bem definido)", "Mais amolecida / Líquida", "Mais ressecada / Ressecamento"];
const SLEEP_HOURS = ["5h ou menos", "6h", "7h", "8h+"];
const SLEEP_QUALITY = ["Ruim", "Regular", "Boa", "Excelente"];

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <Button type="button" variant={on ? "default" : "outline"} className="h-auto whitespace-normal py-2" onClick={onClick}>{children}</Button>;
}

function PersonalDay({ patientId, date, meals }: { patientId: string; date: string; meals: DayMeal[] }) {
  const { data } = useDayLogs(patientId, date);
  return (
    <div className="space-y-2">
      {meals.map((m) => <MealCheckIn key={m.id} patientId={patientId} date={date} meal={{ ...m, options: [] }} log={data?.meals.find((l) => l.meal_id === m.id)} />)}
    </div>
  );
}

/** Monday check-in. Only for today's real date; "Responder depois" hides it until the Diário is opened again. */
export function WeeklyCheckin({ patientId, today, isToday, requestedWeek, dailyKcal, meals, weightKg }: { patientId?: string | undefined; today: string; isToday: boolean; requestedWeek?: string | undefined; dailyKcal: number; meals: DayMeal[]; weightKg: number | null }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const deferCheckin = useServerFn(deferPatientCheckin);
  const defer = useMutation({ mutationFn: deferCheckin, onSuccess: () => qc.invalidateQueries({ queryKey: ["patient-notifications"] }) });
  const spToday = calendarDateInSaoPaulo();
  const viewingToday = isToday && today === spToday;
  const requested = !!requestedWeek && requestedWeek <= spToday && isMonday(requestedWeek);
  const checkinDate = requested && requestedWeek ? requestedWeek : weekStart(spToday);
  const deferWeek = weekStart(checkinDate);
  const snoozeKey = checkinSnoozeKey(patientId ?? "", checkinDate);
  const [later, setLater] = useState(true);
  useEffect(() => {
    // Snooze lasts 6h and requires a new app access (this mount) after it expires.
    const until = Number(localStorage.getItem(snoozeKey) || 0);
    setLater(requested ? false : Date.now() < until);
  }, [snoozeKey, requested, requestedWeek]);
  const remindLater = async () => {
    if (!patientId) return;
    const hide = () => {
      localStorage.setItem(snoozeKey, String(Date.now() + SNOOZE_MS));
      setLater(true);
      if (requested) void navigate({ to: "/aluno", search: {} });
    };
    const tryDefer = (week: string) => defer.mutateAsync({ data: { patientId, week } });
    const candidates = [...new Set([deferWeek, weekStart(spToday)])];
    let synced = false;
    for (const week of candidates) {
      if (!isMonday(week) || week > spToday) continue;
      try {
        await tryDefer(week);
        synced = true;
        break;
      } catch {
        /* try próxima segunda válida */
      }
    }
    if (!synced) toast.error("Não foi possível sincronizar o lembrete; o check-in foi ocultado neste aparelho.");
    hide();
  };
  const [history, setHistory] = useState<{ step: Step; dayIdx: number }[]>([]);
  const [personal, setPersonal] = useState(false);
  const [hungerPeriods, setHungerPeriods] = useState<string[]>([]);
  const [hungerIntensity, setHungerIntensity] = useState<number | null>(null);
  const [bowelFreq, setBowelFreq] = useState<string | null>(null);
  const [bowelCons, setBowelCons] = useState<string | null>(null);
  const [sleepHours, setSleepHours] = useState<string | null>(null);
  const [sleepQuality, setSleepQuality] = useState<string | null>(null);
  const active = !!patientId && (requested || (viewingToday && isMonday(spToday)));
  const { data: done } = useQuery({
    enabled: active,
    queryKey: ["weekly-checkin", patientId, checkinDate],
    queryFn: async () => {
      const { data, error } = await db.from("weekly_checkins").select("id").eq("patient_id", patientId).eq("week_date", checkinDate).maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });
  const [step, setStepRaw] = useState<Step>("intro");
  const [weight, setWeight] = useState("");
  const [mode, setMode] = useState<"manual" | "estimativa" | "ja_registrei" | null>(null);
  const [adherence, setAdherence] = useState<Adherence | null>(null);
  const [consult, setConsult] = useState<boolean | null>(null);
  const [addPast, setAddPast] = useState<boolean | null>(null);
  const [dayIdx, setDayIdx] = useState(0);
  const [act, setAct] = useState(ACTIVITIES_MET[0]!.name);
  const [min, setMin] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const days = lastSevenDays(checkinDate);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const { data: filledDays = 0 } = useQuery({
    enabled: active && done === false,
    queryKey: ["checkin-filled-days", patientId, checkinDate],
    queryFn: async () => {
      const { data } = await db.from("daily_meal_logs").select("log_date").eq("patient_id", patientId).gte("log_date", days[0]).lte("log_date", days[6]);
      return new Set((data ?? []).map((r: { log_date: string }) => r.log_date)).size;
    },
  });

  if (!active || done !== false || later) return null;
  const kg = () => parseFloat(weight.replace(",", "."));

  const push = () => setHistory((h) => [...h, { step, dayIdx }]);
  const setStep = (s: Step) => { push(); setStepRaw(s); };
  const back = () => setHistory((h) => { const last = h[h.length - 1]; if (!last) return h; setStepRaw(last.step); setDayIdx(last.dayIdx); setPersonal(false); return h.slice(0, -1); });
  const nextDay = (after: Step) => { push(); setPersonal(false); if (dayIdx < 6) setDayIdx(dayIdx + 1); else { setDayIdx(0); setStepRaw(after); } };
  const togglePeriod = (p: string) => setHungerPeriods((cur) => p === HUNGER_PERIODS[4] ? (cur.includes(p) ? [] : [p]) : cur.includes(p) ? cur.filter((x) => x !== p) : [...cur.filter((x) => x !== HUNGER_PERIODS[4]), p]);

  const logDietDay = async () => {
    setBusy(true);
    try { for (const m of meals) await saveLog(patientId!, days[dayIdx]!, m.id, m.name, "planned", toItems(m.meal_items)); nextDay("fome"); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const logWorkout = async () => {
    const m = Number(min.replace(",", "."));
    const w = Number.isNaN(kg()) ? weightKg : kg();
    if (m > 0 && w) {
      const met = ACTIVITIES_MET.find((a) => a.name === act)!.met;
      const { error } = await db.from("workout_logs").insert({ patient_id: patientId, log_date: days[dayIdx], activity: act, met, minutes: m, weight_kg: w, kcal: Math.round(workoutKcal(met, w, billableMinutes(act, m))) });
      if (error) { toast.error(error.message); return; }
    }
    setMin(""); nextDay("feedback");
  };
  const finish = async () => {
    setBusy(true);
    const w = kg();
    if (!Number.isNaN(w)) {
      await db.from("weight_logs").delete().eq("patient_id", patientId).eq("logged_on", today);
      await db.from("weight_logs").insert({ patient_id: patientId, logged_on: today, weight_kg: w });
    }
    const { error } = await db.from("weekly_checkins").insert({
      patient_id: patientId, week_date: checkinDate, weight_kg: Number.isNaN(w) ? null : w, diet_mode: mode ?? "ja_registrei", diet_adherence: adherence,
      estimated_daily_kcal: adherence ? estimatedDailyKcal(dailyKcal, adherence) : null, trains_with_consultancy: consult, feedback: feedback.trim() || null,
      hunger_periods: hungerPeriods, hunger_intensity: hungerIntensity, bowel_frequency: bowelFreq, bowel_consistency: bowelCons, sleep_hours: sleepHours, sleep_quality: sleepQuality,
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Check-in semanal enviado!");
    localStorage.removeItem(snoozeKey);
    if (requested) await navigate({ to: "/aluno", search: {} });
    qc.invalidateQueries();
  };

  return (
    <Dialog open onOpenChange={() => {}}>
      <DialogContent className="max-h-[90vh] overflow-y-auto [&>button]:hidden" onInteractOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Check-in semanal</DialogTitle>
          <DialogDescription>Conte como foram os últimos 7 dias.</DialogDescription>
        </DialogHeader>

        {step === "intro" && (
          <div className="space-y-3">
            <p className="text-sm">Vamos revisar sua semana: peso, dieta, fome, intestino, sono e treinos.</p>
            <p className="flex items-center gap-2 rounded-lg bg-muted p-3 text-sm font-semibold"><Clock className="h-4 w-4 text-accent" />Tempo estimado: ~3 a 5 minutos</p>
            <Button className="w-full" onClick={() => setStep("peso")}>Começar</Button>
            <Button variant="outline" className="w-full" disabled={defer.isPending} onClick={remindLater}>Lembrar mais tarde</Button>
          </div>
        )}

        {step === "peso" && (
          <div className="space-y-3">
            <Label>Seu peso hoje (kg)</Label>
            <Input inputMode="decimal" autoFocus value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="Ex.: 72,4" />
            <Button className="w-full" disabled={Number.isNaN(kg())} onClick={() => setStep("dieta")}>Continuar</Button>
          </div>
        )}

        {step === "dieta" && (
          <div className="space-y-3">
            <p className="font-medium">Como foi sua dieta nos últimos 7 dias?</p>
            <Button variant={mode === "manual" ? "default" : "outline"} className="h-auto w-full whitespace-normal py-2" onClick={() => { setMode("manual"); setAdherence(null); }}>Registrar dia a dia</Button>
            <Button variant={mode === "estimativa" ? "default" : "outline"} className="h-auto w-full whitespace-normal py-2" onClick={() => setMode("estimativa")}>Registro simplificado (estimativa)</Button>
            <Button variant={mode === "ja_registrei" ? "default" : "outline"} className="h-auto w-full whitespace-normal py-2" onClick={() => { setMode("ja_registrei"); setAdherence(null); }}>Já registrei tudo / não quero preencher</Button>
            {mode === "estimativa" && (
              <div className="space-y-2 rounded-lg border p-3">
                {ADHERENCE_OPTIONS.map((o) => (
                  <label key={o.key} className="flex cursor-pointer items-start gap-2 text-sm">
                    <input type="radio" className="mt-1 accent-primary" checked={adherence === o.key} onChange={() => setAdherence(o.key)} />{o.label}
                  </label>
                ))}
              </div>
            )}
            {mode === "estimativa" && filledDays > 0 && (
              <div className="space-y-2 rounded-lg border border-accent bg-accent/10 p-3 text-sm">
                <p><b>Atenção:</b> você já preencheu {filledDays} {filledDays === 1 ? "dia" : "dias"} do registro alimentar entre {br(days[0]!)} e {br(days[6]!)}. Ao confirmar o registro simplificado, esses dados serão substituídos pela estimativa semanal no gráfico de progressão.</p>
                <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" className="accent-primary" checked={confirmReplace} onChange={(e) => setConfirmReplace(e.target.checked)} />Entendi, quero substituir</label>
              </div>
            )}
            <Button className="w-full" disabled={!mode || (mode === "estimativa" && (!adherence || (filledDays > 0 && !confirmReplace)))} onClick={() => setStep(mode === "manual" ? "dieta_dias" : "fome")}>Continuar</Button>
          </div>
        )}

        {step === "dieta_dias" && (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-accent">Dia {dayIdx + 1}/7 · {br(days[dayIdx]!)}</p>
            <p className="text-sm">Como foi sua alimentação neste dia?</p>
            {!personal ? (
              <>
                <Button className="w-full" disabled={busy || !meals.length} onClick={logDietDay}>Dieta 100%</Button>
                <Button variant="outline" className="w-full" disabled={!meals.length} onClick={() => setPersonal(true)}>Registro personalizado</Button>
                <Button variant="ghost" className="w-full" onClick={() => nextDay("fome")}>Pular este dia</Button>
              </>
            ) : (
              <>
                <PersonalDay patientId={patientId!} date={days[dayIdx]!} meals={meals} />
                <Button className="w-full" onClick={() => nextDay("fome")}>Concluir este dia</Button>
              </>
            )}
          </div>
        )}

        {step === "fome" && (
          <div className="space-y-3">
            <p className="font-medium">Em quais momentos do dia sentiu mais fome?</p>
            <div className="grid grid-cols-2 gap-2">{HUNGER_PERIODS.map((p) => <Chip key={p} on={hungerPeriods.includes(p)} onClick={() => togglePeriod(p)}>{p}</Chip>)}</div>
            <p className="font-medium">Intensidade da fome (0 a 10)</p>
            <div className="grid grid-cols-6 gap-1">{Array.from({ length: 11 }, (_, n) => <Chip key={n} on={hungerIntensity === n} onClick={() => setHungerIntensity(n)}>{n}</Chip>)}</div>
            <p className="text-xs text-muted-foreground">0 = sem fome fora do normal · 10 = fome extrema/incontrolável</p>
            <Button className="w-full" disabled={!hungerPeriods.length || hungerIntensity === null} onClick={() => setStep("intestino")}>Continuar</Button>
          </div>
        )}

        {step === "intestino" && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Essas informações ajudam a cuidar da sua saúde digestiva. 🌿</p>
            <p className="font-medium">Com que frequência seu intestino funcionou?</p>
            <div className="grid gap-2">{BOWEL_FREQ.map((p) => <Chip key={p} on={bowelFreq === p} onClick={() => setBowelFreq(p)}>{p}</Chip>)}</div>
            <p className="font-medium">Como estava a consistência?</p>
            <div className="grid gap-2">{BOWEL_CONS.map((p) => <Chip key={p} on={bowelCons === p} onClick={() => setBowelCons(p)}>{p}</Chip>)}</div>
            <Button className="w-full" disabled={!bowelFreq || !bowelCons} onClick={() => setStep("sono")}>Continuar</Button>
          </div>
        )}

        {step === "sono" && (
          <div className="space-y-3">
            <p className="font-medium">Quantas horas dormiu por noite, em média?</p>
            <div className="grid grid-cols-4 gap-2">{SLEEP_HOURS.map((p) => <Chip key={p} on={sleepHours === p} onClick={() => setSleepHours(p)}>{p}</Chip>)}</div>
            <p className="font-medium">Como foi a qualidade do sono?</p>
            <div className="grid grid-cols-2 gap-2">{SLEEP_QUALITY.map((p) => <Chip key={p} on={sleepQuality === p} onClick={() => setSleepQuality(p)}>{p}</Chip>)}</div>
            <Button className="w-full" disabled={!sleepHours || !sleepQuality} onClick={() => setStep("treino")}>Continuar</Button>
          </div>
        )}

        {step === "treino" && (
          <div className="space-y-3">
            <p className="font-medium">Você fez os seus treinos pela consultoria?</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant={consult === true ? "default" : "outline"} onClick={() => { setConsult(true); setAddPast(null); }}>Sim</Button>
              <Button variant={consult === false ? "default" : "outline"} onClick={() => { setConsult(false); setAddPast(null); }}>Não, faço fora</Button>
            </div>
            {consult !== null && (
              <>
                <p className="text-sm">{consult ? "Gostaria de acrescentar algum treino que esqueceu de marcar no app de treino?" : "Gostaria de acrescentar manualmente os treinos feitos na semana passada?"}</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant={addPast === true ? "default" : "outline"} onClick={() => setAddPast(true)}>Sim</Button>
                  <Button variant={addPast === false ? "default" : "outline"} onClick={() => setAddPast(false)}>Não</Button>
                </div>
                {consult && addPast && <p className="rounded-lg bg-muted p-3 text-sm">Vá para o app de treino e acrescente treinos anteriores apenas mudando a data do treino no topo superior para uma data anterior ao dia de hoje.</p>}
              </>
            )}
            <Button className="w-full" disabled={consult === null || addPast === null} onClick={() => setStep(!consult && addPast ? "treino_dias" : "feedback")}>Continuar</Button>
          </div>
        )}

        {step === "treino_dias" && (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-accent">Dia {dayIdx + 1}/7 · {br(days[dayIdx]!)}</p>
            <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={act} onChange={(e) => setAct(e.target.value)}>
              {ACTIVITIES_MET.map((a) => <option key={a.name}>{a.name}</option>)}
            </select>
            <Input inputMode="numeric" placeholder="Minutos (deixe vazio se não treinou)" value={min} onChange={(e) => setMin(e.target.value)} />
            <Button className="w-full" onClick={logWorkout}>{min ? "Registrar e avançar" : "Não treinei / avançar"}</Button>
          </div>
        )}

        {step === "feedback" && (
          <div className="space-y-3">
            <Label>Recado para o seu nutricionista (opcional)</Label>
            <Textarea rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Ex.: minha rotina mudou e tive mais dificuldade" />
            <Button className="w-full" disabled={busy} onClick={finish}>Enviar check-in</Button>
          </div>
        )}

        {step !== "intro" && (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" disabled={!history.length} onClick={back}><ArrowLeft className="mr-1 h-4 w-4" />Voltar</Button>
            <Button variant="ghost" disabled={defer.isPending} onClick={remindLater}>Lembrar mais tarde</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
