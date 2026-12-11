import { Inline } from "@/components/RichText";
import { OptionsCarousel } from "@/components/OptionsCarousel";
import { createFileRoute } from "@tanstack/react-router";
import { RichTextView } from "@/components/RichText";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CalendarDays, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { ptBR } from "date-fns/locale";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import dietaIcon from "@/assets/diary-icons/dieta.png.asset.json";
import { WaterHistoryChart } from "@/components/WaterHistoryChart";
import aguaIcon from "@/assets/diary-icons/agua.png.asset.json";
import treinoIcon from "@/assets/diary-icons/treino.png.asset.json";
import pesoIcon from "@/assets/diary-icons/peso.png.asset.json";
import notasIcon from "@/assets/diary-icons/notas-v2.png.asset.json";
import { DiaryCarousel } from "@/components/DiaryCarousel";
import { allowsManualWorkouts } from "@/lib/patient-dashboard";
import { Button } from "@/components/ui/button";
import { dietForDateQuery } from "@/lib/student-diet";
import { fmt, macrosFor, sumMacros, type Macros } from "@/lib/nutrition";
import { SubstituteDialog } from "@/components/SubstituteDialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { supabase } from "@/integrations/supabase/client";
import { DiaryHistoryCalendar } from "@/components/DiaryHistoryCalendar";
import { DiaryPesoDiretrizesCard, DiaryPesoMetasCard, DiaryPesoProgressaoCard, DiaryStudentPanels, DiaryWeightCard, ExtraMealLogs, FullDietToggle, HydrationCard, MealCheckIn, OtherDrinksCard, SummaryPanel, WaterQuickAmountEditor, WeeklyMetasCard, WorkoutSection, useDayLogs } from "@/components/DiaryWidgets";
import { dailyBaseGoal, diaryTargets, dayMonthLabel, relativeDayLabel, showDiaryTodayJumpButton, toISODate, waterGoalMl } from "@/lib/diary";
import { warmPushServiceWorker } from "@/lib/push-client";
import { PatientReminders } from "@/components/PatientReminders";
import { WeeklyCheckin } from "@/components/WeeklyCheckin";
import { groupClasses, orderByGroup } from "@/lib/food-groups";
import { cn } from "@/lib/utils";
import { usePatientTour, usePatientTourPrepareStep } from "@/components/PatientOnboarding";
import type { SpotlightStep } from "@/components/SpotlightTour";

export const Route = createFileRoute("/_authenticated/aluno/")({
  validateSearch: (search: Record<string, unknown>): { checkin?: string } => {
    const checkin = search["checkin"];
    return typeof checkin === "string" && /^\d{4}-\d{2}-\d{2}$/.test(checkin) ? { checkin } : {};
  },
  head: () => ({ meta: [{ title: "Diário — Caio Correa" }, { name: "description", content: "Suas refeições de hoje." }, { property: "og:title", content: "Diário — Caio Correa" }, { property: "og:description", content: "Suas refeições de hoje." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Today,
});

function MealMacroLine({ m }: { m: Macros }) {
  return (
    <div className="flex items-center justify-between gap-3 pt-1">
      <div className="flex gap-x-5 font-sans text-sm text-[#4e5e59] dark:text-[#965d52]">
        <span>P {fmt(m.protein, 1)}g</span><span>C {fmt(m.carbs, 1)}g</span><span>G {fmt(m.fat, 1)}g</span>
      </div>
      <Dialog>
        <DialogTrigger asChild>
          <button type="button" aria-label="Como registrar refeições" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#4e5e59] pr-px font-display text-sm font-bold italic leading-none text-[#1D473B] dark:border-[#51322c] dark:text-[#F25830]">i</button>
        </DialogTrigger>
        <DialogContent className="[&>button>svg]:h-6 [&>button>svg]:w-6">
          <DialogHeader><DialogTitle className="font-display">Como registrar refeições</DialogTitle></DialogHeader>
          <ul className="list-disc space-y-2 pl-5 text-sm">
            <li>Desmarque o quadrado dos alimentos que você não comeu.</li>
            <li>Ajuste a quantidade em gramas se comeu mais ou menos.</li>
            <li>Use “Substituir” para trocar um alimento por um equivalente.</li>
            <li>Use “+ Adicionar alimento” para incluir algo fora do plano.</li>
            <li>Ao final, toque em “Registrar refeição”.</li>
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MacroRow({ m }: { m: Macros }) {
  return (
    <div className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">
      <span className="font-semibold text-accent">{fmt(m.kcal)} kcal</span>
      <span>C {fmt(m.carbs, 1)}g</span><span>P {fmt(m.protein, 1)}g</span><span>G {fmt(m.fat, 1)}g</span><span>F {fmt(m.fiber, 1)}g</span>
    </div>
  );
}

function Today() {
  const { checkin } = Route.useSearch();
  const [offset, setOffset] = useState(0);
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const { data: diets = [], isLoading } = useQuery(dietForDateQuery(date));
  const [sel, setSel] = useState(0);
  const [calOpen, setCalOpen] = useState(false);
  const [tab, setTab] = useState("macros");
  const [trainingOpenRequest, setTrainingOpenRequest] = useState(0);
  const [historyDate, setHistoryDate] = useState(() => new Date());
  const [mealAccordion, setMealAccordion] = useState<string | undefined>(undefined);
  const { tourActive } = usePatientTour();
  const prepareTourStep = useCallback((step: SpotlightStep) => {
    if (step.openMeal) {
      setTab("macros");
      setMealAccordion("0");
      return;
    }
    setMealAccordion(undefined);
    if (step.tab) setTab(step.tab);
  }, []);
  usePatientTourPrepareStep(prepareTourStep);
  useEffect(() => { warmPushServiceWorker(); }, []);
  const diet = diets[sel] ?? diets[0] ?? null;
  const { data: patient } = useQuery({
    queryKey: ["my-patient"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data } = await supabase.from("patients").select("*").eq("user_id", u.user!.id).maybeSingle();
      return data;
    },
  });
  const iso = toISODate(date);
  const { data: day } = useDayLogs(patient?.id, iso);
  const logs = day?.meals ?? [];
  const consumed = sumMacros(logs.map((l) => ({ kcal: Number(l.kcal), carbs: Number(l.carbs), protein: Number(l.protein), fat: Number(l.fat), fiber: Number(l.fiber) })));
  const burned = (day?.workouts ?? []).reduce((a, w) => a + Number(w.kcal), 0);
  const { data: weightKg } = useQuery({
    enabled: !!patient,
    queryKey: ["weight-logs", patient?.id, "at", iso],
    queryFn: async () => {
      const { data } = await supabase.from("weight_logs").select("weight_kg").eq("patient_id", patient!.id).lte("logged_on", iso).order("logged_on", { ascending: false }).limit(1).maybeSingle();
      return data ? Number(data.weight_kg) : patient!.weight_kg != null ? Number(patient!.weight_kg) : null;
    },
  });

  const meals = [...(diet?.meals ?? [])].sort((a, b) => a.position - b.position);
  const mealTotals = meals.map((m) => sumMacros(m.meal_items.map((i) => macrosFor(i.foods!, Number(i.grams)))));
  const planTotals = sumMacros(mealTotals);
  const pickDate = (d?: Date) => {
    if (!d) return;
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const x = new Date(d); x.setHours(0, 0, 0, 0);
    setOffset(Math.round((x.getTime() - t.getTime()) / 86400000));
    setCalOpen(false);
  };
  const patientServiceType = (patient as { service_type?: string | null } | undefined)?.service_type;
  const hideTreinoFixedPanels =
    tab === "treino"
    && (allowsManualWorkouts(patientServiceType) || patientServiceType === "dieta_treino");
  const hidePesoDuplicateFixedPanels = tab === "peso" || tab === "metas";
  const showFixedDiaryPanels =
    !!patient
    && tab !== "macros"
    && tab !== "agua"
    && tab !== "historico"
    && !hideTreinoFixedPanels;

  return (
    <div className="space-y-6">
      <div className="mb-8" data-tour="diary-date">
        <Popover open={calOpen} onOpenChange={setCalOpen}>
          <PopoverTrigger asChild>
            <button type="button" className="text-left" aria-label="Escolher data no calendário">
              <p className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-[0.08em] text-brand-ink md:text-xl">{dayMonthLabel(date)}<CalendarDays className="h-5 w-5" /></p>
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar mode="single" selected={date} onSelect={pickDate} locale={ptBR} />
          </PopoverContent>
        </Popover>
        <div className="mt-4 flex items-center justify-between gap-4">
          <h1 className="min-w-0 font-display text-4xl font-medium text-ink">{relativeDayLabel(offset, date)}</h1>
          <div className={`flex shrink-0 items-center text-brand-ink opacity-60 ${showDiaryTodayJumpButton(offset) ? "gap-1" : "-space-x-1"}`}>
            <button
              type="button"
              className="inline-flex items-center justify-center bg-transparent p-0.5"
              aria-label="Dia anterior"
              onClick={() => setOffset((value) => value - 1)}
            >
              <ChevronLeft className="h-9 w-9" aria-hidden />
            </button>
            {showDiaryTodayJumpButton(offset) ? (
              <button
                type="button"
                className="px-1 font-display text-sm font-semibold tracking-wide"
                aria-label="Voltar para hoje"
                onClick={() => setOffset(0)}
              >
                Hoje
              </button>
            ) : null}
            <button
              type="button"
              className="inline-flex items-center justify-center bg-transparent p-0.5"
              aria-label="Próximo dia"
              onClick={() => setOffset((value) => value + 1)}
            >
              <ChevronRight className="h-9 w-9" aria-hidden />
            </button>
          </div>
        </div>
      </div>
      <PatientReminders patientId={patient?.id} date={iso} />
      {!tourActive && (
        <WeeklyCheckin patientId={patient?.id} today={iso} isToday={offset === 0} requestedWeek={checkin} dailyKcal={dailyBaseGoal(diet)} meals={meals} weightKg={weightKg ?? null} />
      )}
      {isLoading && <p className="text-muted-foreground">Carregando...</p>}
      <DiaryCarousel
        fluidSlides={["historico"]}
        activeKey={tab === "metas" ? "peso" : tab}
        onChange={(key) => {
          setTab(key);
          if (key === "treino" && !allowsManualWorkouts((patient as { service_type?: string } | undefined)?.service_type)) {
            setTrainingOpenRequest((request) => request + 1);
          }
        }}
        onTabClick={(key) => {
          if (key === "treino" && !allowsManualWorkouts((patient as { service_type?: string } | undefined)?.service_type)) {
            setTrainingOpenRequest((request) => request + 1);
          }
        }}
        slides={[
        { key: "macros", icon: dietaIcon.url, label: "Calorias e macros", content: <SummaryPanel consumed={consumed} burned={burned} target={diaryTargets(diet, meals.length ? planTotals : { carbs: Number(diet?.target_carbs ?? 0), protein: Number(diet?.target_protein ?? 0), fat: Number(diet?.target_fat ?? 0), fiber: Number(diet?.target_fiber ?? 0) })} /> },
        ...(patient ? [
          {
            key: "agua",
            icon: aguaIcon.url,
            label: "Água",
            content: (pagination: ReactNode) => (
              <div className="space-y-4">
                <div data-tour="agua-card">
                  <HydrationCard
                    patientId={patient.id}
                    date={iso}
                    water={day?.journal?.water_ml ?? 0}
                    goal={waterGoalMl(
                      (patient as { daily_water_goal_ml?: number | null }).daily_water_goal_ml,
                      day?.journal?.water_goal_ml,
                    )}
                  />
                </div>
                {pagination}
                <OtherDrinksCard patientId={patient.id} date={iso} logs={logs} />
              </div>
            ),
          },
          {
            key: "treino",
            icon: treinoIcon.url,
            label: "Treinos",
            content: (pagination: ReactNode) => (
              <WorkoutSection
                trainingOpenRequest={trainingOpenRequest}
                patientId={patient.id}
                date={iso}
                weightKg={weightKg ?? null}
                workouts={day?.workouts ?? []}
                manual={allowsManualWorkouts((patient as { service_type?: string }).service_type)}
                serviceType={(patient as { service_type?: string | null }).service_type}
                email={patient.email}
                pagination={pagination}
              />
            ),
          },
          {
            key: "peso",
            icon: pesoIcon.url,
            label: "Peso",
            content: (pagination: ReactNode) => (
              <div className="space-y-4">
                <WeeklyMetasCard
                  patientId={patient.id}
                  date={iso}
                  serviceType={(patient as { service_type?: string | null }).service_type}
                  diet={diet}
                  consumedToday={consumed}
                  mealsCount={meals.length}
                  todayWaterMl={day?.journal?.water_ml ?? 0}
                  waterGoalMl={waterGoalMl(
                    (patient as { daily_water_goal_ml?: number | null }).daily_water_goal_ml,
                    day?.journal?.water_goal_ml,
                  )}
                  weightKg={weightKg ?? null}
                  weightGoals={{
                    weight_goal_target_kg: (patient as { weight_goal_target_kg?: number | null }).weight_goal_target_kg ?? null,
                    weight_goal_weekly_kg: (patient as { weight_goal_weekly_kg?: number | null }).weight_goal_weekly_kg ?? null,
                  }}
                />
                <div className="origin-center scale-125 pt-1">{pagination}</div>
                <DiaryWeightCard
                  patientId={patient.id}
                  slidePanel
                  embedProgressChart
                  patientForChart={{
                    id: patient.id,
                    weight_kg: weightKg ?? (patient as { weight_kg?: number | null }).weight_kg ?? null,
                  }}
                />
                <DiaryPesoMetasCard
                  patientId={patient.id}
                  date={iso}
                  serviceType={(patient as { service_type?: string | null }).service_type}
                  diet={diet}
                  consumedToday={consumed}
                  mealsCount={meals.length}
                  todayWaterMl={day?.journal?.water_ml ?? 0}
                  waterGoalMl={waterGoalMl(
                    (patient as { daily_water_goal_ml?: number | null }).daily_water_goal_ml,
                    day?.journal?.water_goal_ml,
                  )}
                  weightKg={weightKg ?? null}
                  weightGoals={{
                    weight_goal_target_kg: (patient as { weight_goal_target_kg?: number | null }).weight_goal_target_kg ?? null,
                    weight_goal_weekly_kg: (patient as { weight_goal_weekly_kg?: number | null }).weight_goal_weekly_kg ?? null,
                  }}
                />
                <DiaryPesoDiretrizesCard patientId={patient.id} diet={diet} />
                <DiaryPesoProgressaoCard
                  patientId={patient.id}
                  patient={{
                    id: patient.id,
                    weight_kg: weightKg ?? (patient as { weight_kg?: number | null }).weight_kg ?? null,
                  }}
                />
              </div>
            ),
          },
          { key: "historico", icon: notasIcon.url, label: "Histórico", content: (pagination: ReactNode) => <DiaryHistoryCalendar patientId={patient.id} selected={historyDate} onSelect={setHistoryDate} afterCalendar={pagination} /> },
        ] : []),
      ]} />
      {showFixedDiaryPanels && !hidePesoDuplicateFixedPanels && (
        <div className="space-y-3">
          <DiaryWeightCard patientId={patient.id} />
          <DiaryStudentPanels
            patientId={patient.id}
            date={iso}
            serviceType={(patient as { service_type?: string | null }).service_type}
            diet={diet}
            consumedToday={consumed}
            mealsCount={meals.length}
            todayWaterMl={day?.journal?.water_ml ?? 0}
            waterGoalMl={waterGoalMl(
              (patient as { daily_water_goal_ml?: number | null }).daily_water_goal_ml,
              day?.journal?.water_goal_ml,
            )}
            weightKg={weightKg ?? null}
            weightGoals={{
              weight_goal_target_kg: (patient as { weight_goal_target_kg?: number | null }).weight_goal_target_kg ?? null,
              weight_goal_weekly_kg: (patient as { weight_goal_weekly_kg?: number | null }).weight_goal_weekly_kg ?? null,
            }}
          />
        </div>
      )}
      {tab === "agua" && patient && <WaterHistoryChart patientId={patient.id} goal={waterGoalMl((patient as { daily_water_goal_ml?: number | null }).daily_water_goal_ml, day?.journal?.water_goal_ml)} />}
      {tab === "agua" && patient && <div className="-mt-2 flex justify-end"><WaterQuickAmountEditor /></div>}
      {tab === "macros" && <div className="space-y-4">
      {patient && diet && <FullDietToggle patientId={patient.id} date={iso} meals={meals} logs={logs} />}
      {isLoading ? null : !diet ? (
        <div className="rounded-xl border bg-card p-10 text-center text-muted-foreground">
          Seu nutricionista não tem plano para este dia.
        </div>
      ) : (
        <>
          {diets.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {diets.map((d, i) => (
                <Button key={d.id} size="sm" variant={d.id === diet.id ? "default" : "outline"} onClick={() => setSel(i)}>{d.name}</Button>
              ))}
            </div>
          )}
          {meals.length === 0 && <p className="text-muted-foreground">O plano ainda não tem refeições.</p>}
          {meals.length > 0 && (
            <Accordion
              type="single"
              collapsible
              value={mealAccordion}
              onValueChange={setMealAccordion}
              className="rounded-2xl border border-[#4e5e59] bg-[#fdfbf8] px-5 dark:border-[#51322c] dark:bg-[#2b2b2b]"
            >
              {meals.map((m, idx) => (
                <AccordionItem key={m.id} value={String(idx)} className="relative border-b-0 after:absolute after:inset-x-0 after:bottom-0 after:h-px after:rounded-full after:bg-[#4e5e59] last:after:hidden dark:after:bg-[#51322c]">
                  <AccordionTrigger className="py-5 hover:no-underline [&>svg]:text-[#1D473B] dark:[&>svg]:text-[#F25830]">
                    <span className="flex flex-1 items-baseline justify-between gap-3 pr-4 text-left">
                      {(() => { const lg = logs.find((l) => l.meal_id === m.id); return (<>
                      <span className="flex items-center gap-2 font-display text-lg font-medium">{capFirst(m.name)}
                        {lg && <span aria-label="Refeição registrada" className="flex h-5 w-5 items-center justify-center rounded-md bg-[#1D473B] text-white dark:bg-[#F25830] dark:text-black"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>}
                      </span>
                      <span className="font-display text-sm font-normal text-foreground">
                        {m.time_of_day} · <span className="text-[#F25830] dark:text-[#337d68]">{fmt(lg ? Number(lg.kcal) : mealTotals[idx]!.kcal)} kcal</span>
                      </span></>); })()}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="space-y-3">
                    {(() => { const lg = logs.find((l) => l.meal_id === m.id); return <MealMacroLine m={lg ? { kcal: Number(lg.kcal), carbs: Number(lg.carbs), protein: Number(lg.protein), fat: Number(lg.fat), fiber: Number(lg.fiber) } : mealTotals[idx]!} />; })()}
                    <div className="h-px rounded-full bg-[#4e5e59] dark:bg-[#F25830]" />
                    {m.notes && <p className="whitespace-pre-line text-sm italic text-muted-foreground">Obs.: <Inline text={m.notes} /></p>}
                    {patient && (() => { const lg = logs.find((l) => l.meal_id === m.id); return lg ? <ul className="divide-y divide-[#4e5e59]/30 dark:divide-[#51322c]">
                      {(lg.items ?? []).filter((it) => !it.omitted).map((it, k) => (
                        <li key={k} className="flex items-center justify-between gap-3 py-3.5 font-sans text-sm text-[#191919] dark:text-[#F5F1E8]">
                          <span className="min-w-0 flex-1 leading-snug">{it.name}{!it.replaces && !lg.source.startsWith("opção") && !m.meal_items.some((mi) => (mi.foods?.name ?? "").trim().toLowerCase() === String(it.name ?? "").trim().toLowerCase()) && <span className="ml-2 text-xs text-accent">Extra</span>}</span>
                          <span className="shrink-0 whitespace-nowrap font-sans text-sm">{fmt(Number(it.grams))}g · {fmt(Number(it.kcal))} kcal</span>
                        </li>
                      ))}
                    </ul> : null; })()}
                    {!patient && <ul className="divide-y">
                      {orderByGroup(m.meal_items).map((i, _, arr) => (
                        <li key={i.id} className={cn("py-2 text-sm", i.group_key && cn("border-l-4 bg-muted/40 pl-3", groupClasses(arr).get(i.group_key)))}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex-1">{i.foods?.name}</span>
                            <span className="font-medium">{fmt(Number(i.grams))}g</span>
                            {i.foods && <SubstituteDialog food={i.foods} grams={Number(i.grams)} />}
                          </div>
                          {i.notes && <p className="mt-1 text-xs italic text-muted-foreground">Obs.: {i.notes}</p>}
                        </li>
                      ))}
                    </ul>}
                    {!patient && m.options.length > 0 && (
                      <div className="space-y-2 border-t pt-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-accent">Opções de substituição</p>
                        <OptionsCarousel items={m.options.map((o) => (
                          <div key={o.id} className="h-full rounded-lg bg-secondary p-3 text-sm">
                            <p className="pr-16 font-medium">{o.name && !/^op[çc][ãa]o\s*\d*$/i.test(o.name.trim()) ? o.name : capFirst(m.name)}</p>
                            <MacroRow m={sumMacros(o.meal_items.map((i) => macrosFor(i.foods!, Number(i.grams))))} />
                            <ul className="mt-1 space-y-1">
                              {orderByGroup(o.meal_items).map((i, _, arr) => (
                                <li key={i.id} className={cn(i.group_key && cn("border-l-4 pl-2", groupClasses(arr).get(i.group_key)))}>
                                  {i.foods?.name} ({fmt(Number(i.grams))}g)
                                  {i.notes && <span className="block text-xs italic text-muted-foreground">Obs.: {i.notes}</span>}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))} />
                      </div>
                    )}
                    {patient && <MealCheckIn patientId={patient.id} date={iso} meal={m} log={logs.find((l) => l.meal_id === m.id)} />}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}
          {([["water_intake", "Ingestão de água"], ["free_meal", "Refeição livre"], ["supplements", "Suplementos & Manipulados"], ["general_guidelines", "Orientações gerais"]] as const).some(([k]) => diet[k]) && (
            <div className="space-y-3 rounded-xl border bg-card p-5">
              <h2 className="font-display text-lg font-bold">Observações gerais</h2>
              {([["water_intake", "Ingestão de água"], ["free_meal", "Refeição livre"], ["supplements", "Suplementos & Manipulados"], ["general_guidelines", "Orientações gerais"]] as const).filter(([k]) => diet[k]).map(([k, label]) => (
                <div key={k}>
                  <p className="text-xs font-semibold uppercase tracking-wide text-accent">{label}</p>
                  <RichTextView value={diet[k] ?? ""} />
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {patient && <ExtraMealLogs patientId={patient.id} date={iso} logs={logs} />}
      </div>}
    </div>
  );
}


function capFirst(s: string) { const t = s.trim(); return t ? t.charAt(0).toLocaleUpperCase("pt-BR") + t.slice(1) : t; }
