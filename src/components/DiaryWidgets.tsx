import { useWaterQuickMl, parseWaterQuick, requestWaterQuickEdit, WATER_QUICK_EDIT_EVT } from "@/lib/water-quick";
import { searchBrandedFoods } from "@/lib/branded-foods.functions";
import { analyzeMealAudio, analyzeMealPhoto } from "@/lib/meal-photo.functions";
import { useServerFn } from "@tanstack/react-start";
import { brandedLabel, foodTags } from "@/lib/branded-foods";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { householdMeasures } from "@/lib/household-measures";
import { BadgeCheck, Camera, Check, ChevronDown, Loader2, Mic, Square, SquarePen, Droplets, Dumbbell, NotebookPen, Plus, Search, Star, Trash2, Undo2, X } from "lucide-react";
import { fetchAllFoods } from "@/lib/foods-api";
import { isBeverageFoodName, isPlainWaterName, sortFoodsFavoritesFirst } from "@/lib/beverage-foods";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmt, macrosFor, sumMacros, type Macros } from "@/lib/nutrition";
import { ACTIVITIES_MET, adjustedLogItems, billableMinutes, rescaleLoggedItem, remainingKcal, toISODate, workoutKcal } from "@/lib/diary";
import { useTrainingEmbedChrome } from "@/components/TrainingEmbedChrome";
import { TRAINING_DIARY_URL } from "@/lib/partner-apps";
import { originFromPartnerUrl, parseTrainingEmbedChromeMessage } from "@/lib/training-embed-chrome";
import {
  buildDiaryPatientMetas,
  coachGuidelineBullets,
  coachMetasToDiaryItems,
  diaryMetasCarouselStats,
  mergeDiaryPatientMetas,
  isMissingCoachGoalsTableError,
  weeklyMetasGoals,
  weekStart,
  type DiaryMetaStatus,
  type DiaryPatientMeta,
  type PatientDiaryGuidelineRow,
  type PatientDiaryMetaRow,
} from "@/lib/monitoring";
import { foodFromLogItem, isOtherDrinkLog, OTHER_DRINK_LOG_SOURCE, recipeToLogItems, toLogItems, withRecipe, type Food, type LogItem, type MealLog, type PlanItem, type RecipeInfo, type RecipeOption } from "@/lib/diary-log";
import { PatientMealOptions, type SnackLink } from "@/components/PatientMealOptions";
import { SubstituteDialog } from "@/components/SubstituteDialog";
import { RecipeContribution } from "@/components/RecipeContribution";
import { parseSteps } from "@/lib/snack-options";
import { TrainingSheetEmbed } from "@/components/TrainingSheetEmbed";
import { WorkoutDayCard } from "@/components/WorkoutHistory";
import { latestValidWeight, WeightChart } from "@/components/WeightTracking";
import { WorkoutProgress } from "@/components/WorkoutProgress";
import { RichTextView } from "@/components/RichText";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { DiaryDietProgressCharts, useProgressHistoryData, type ProgressHistoryRow, type ProgressMacroKey } from "@/components/ProgressHistory";
import { DiaryBalanceProgressChart } from "@/components/DiaryProgressCharts";
import type { DiaryProgressInput } from "@/lib/diary-progress-charts";
import { cardioPace } from "@/lib/workout-report";
import { useKeyboardViewport } from "@/hooks/use-keyboard-viewport";
import { cn } from "@/lib/utils";
import { dietGuidelineItemsFromFields } from "@/lib/rich-text";
import { getPatientTrainingGuidelineItems } from "@/lib/training-builder.functions";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export type { LogItem, MealLog } from "@/lib/diary-log";
type Workout = { id: string; activity: string; minutes: number; kcal: number; source: string };

export function useDayLogs(patientId: string | undefined, date: string) {
  return useQuery({
    enabled: !!patientId,
    queryKey: ["day-logs", patientId, date],
    queryFn: async () => {
      const [m, w, j] = await Promise.all([
        db.from("daily_meal_logs").select("*").eq("patient_id", patientId).eq("log_date", date).order("created_at"),
        db.from("workout_logs").select("*").eq("patient_id", patientId).eq("log_date", date).order("created_at"),
        db.from("daily_journal").select("*").eq("patient_id", patientId).eq("log_date", date).maybeSingle(),
      ]);
      for (const r of [m, w, j]) if (r.error) throw r.error;
      return { meals: (m.data ?? []) as MealLog[], workouts: (w.data ?? []) as Workout[], journal: j.data as { water_ml: number; water_goal_ml: number; notes: string | null } | null };
    },
  });
}

const useRefresh = (patientId: string, date: string) => {
  const qc = useQueryClient();
  return useCallback(() => {
    void qc.invalidateQueries({ queryKey: ["day-logs", patientId, date] });
    void qc.invalidateQueries({ queryKey: ["diary-patient-metas", patientId] });
    void qc.invalidateQueries({ queryKey: ["week-treinos", patientId] });
    void qc.invalidateQueries({ queryKey: ["diary-history-days", patientId] });
    void qc.invalidateQueries({ queryKey: ["diary-history-workouts", patientId, date] });
  }, [qc, patientId, date]);
};

const diaryHeroCard = "overflow-hidden rounded-3xl bg-[#1D473B] p-6 dark:bg-[#F25830]";
const diaryHeroText = "text-[#F5F1E8] dark:text-[#191919]";
const diaryHeroTrack = "bg-[#3e5f50] dark:bg-[#bc3a24]";
const diaryHeroFill = "bg-[#F25830] dark:bg-[#1D473B]";
const diaryHeroTrackStroke = "stroke-[#3e5f50] dark:stroke-[#bc3a24]";
const diaryHeroFillStroke = "stroke-[#F25830] dark:stroke-[#1D473B]";
const diaryWeightCard = "min-w-0 rounded-2xl border border-[#4e5e59] bg-[#fdfbf8] p-4 dark:border-[#51322c] dark:bg-[#2b2b2b]";
/** Same shell as Histórico → Dieta/Treino boxes (aba Peso). */
const diaryPesoPanelCard =
  "min-w-0 overflow-hidden rounded-2xl border border-[#4e5e59] bg-[#fdfbf8] dark:border-[#51322c] dark:bg-[#2b2b2b]";
const diaryPesoPanelTitle = "font-display text-lg font-normal text-ink dark:text-[#F5F1E8]";
const diaryWeightMuted = "text-[#4e5e59] dark:text-[#965d52]";
const diaryWeightAccent = "text-[#F25830] dark:text-[#337d68]";
const diaryWeightField =
  "box-border h-10 min-w-0 w-[4.75rem] shrink-0 rounded-lg border border-[#4e5e59] bg-[#fdfbf8] px-3 font-sans text-sm text-ink placeholder:font-sans placeholder:text-[#4e5e59] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring dark:border-[#51322c] dark:bg-[#2b2b2b] dark:text-[#F5F1E8] dark:placeholder:text-[#965d52]";
const diaryPanelTitle = "font-display text-sm font-normal text-ink dark:text-[#F5F1E8]";
const diaryPanelChevron = "[&>svg]:text-[#1D473B] dark:[&>svg]:text-[#F25830]";
const diaryPanelDivider = "h-px rounded-full bg-[#4e5e59] dark:bg-[#51322c]";
const diaryPillActive = "bg-[#1D473B] text-[#F5F1E8] dark:bg-[#F25830] dark:text-[#191919]";
const diaryPillIdle =
  "border border-[#4e5e59] bg-[#fdfbf8] text-[#1D473B] dark:border-[#51322c] dark:bg-[#2b2b2b] dark:text-[#F5F1E8]";
const diaryGuidelineKeys = [
  ["water_intake", "Ingestão de água"],
  ["free_meal", "Refeição livre"],
  ["supplements", "Suplementos & Manipulados"],
  ["general_guidelines", "Orientações gerais"],
] as const;
type DiaryDietGuidelines = Partial<Record<(typeof diaryGuidelineKeys)[number][0], string | null>> | null;
function brWeightDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function formatWeightKg(value: number) {
  return value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}

function RemainingRing({ rest, available }: { rest: number; available: number }) {
  const over = rest < 0;
  const used = available > 0 ? Math.min(1, Math.max(0, (available - rest) / available)) : over ? 1 : 0;
  const r = 52, c = 2 * Math.PI * r;
  return (
    <div className="relative mx-auto h-36 w-36 shrink-0 sm:h-44 sm:w-44">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="8" className={diaryHeroTrackStroke} />
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="8" strokeLinecap="round"
          className={over ? "stroke-destructive dark:stroke-[#660c0c]" : diaryHeroFillStroke}
          strokeDasharray={c} strokeDashoffset={c * (1 - used)} style={{ transition: "stroke-dashoffset .5s" }} />
      </svg>
      <div className={`absolute inset-0 flex flex-col items-center justify-center ${diaryHeroText}`}>
        <p className="whitespace-nowrap font-display text-[26px] font-medium leading-none tabular-nums sm:text-[32px]">{over ? `+${fmt(-rest)}` : fmt(rest)}<span className="ml-1 font-sans text-[12px] font-normal">kcal</span></p>
        <p className="mt-1 font-sans text-[13px] font-normal">{over ? "Excedido" : "Restantes"}</p>
      </div>
    </div>
  );
}

function SideStat({ value, label }: { value: number; label: string }) {
  return (
    <div className={`min-w-0 text-center ${diaryHeroText}`}>
      <p className="whitespace-nowrap font-display text-[20px] font-medium leading-none tabular-nums sm:text-[26px]">{fmt(value)}<span className="ml-1 font-sans text-[12px] font-normal">kcal</span></p>
      <p className="mt-1 font-sans text-[13px] font-normal">{label}</p>
    </div>
  );
}

function MetasGoalBar({ label, done, goal }: { label: string; done: number; goal: number }) {
  const pct = goal > 0 ? Math.min(100, (done / goal) * 100) : 0;
  return (
    <div className="min-w-0 self-center">
      <p className={`truncate font-sans text-[15px] font-normal sm:text-base ${diaryHeroText}`}>{label}</p>
      <div className={`mt-2 h-3 rounded-full ${diaryHeroTrack}`}>
        <div className={`h-3 rounded-full transition-all ${diaryHeroFill}`} style={{ width: `${pct}%` }} />
      </div>
      <p className={`mt-2 font-display text-base font-medium tabular-nums sm:text-lg ${diaryHeroText}`}>
        {done} / {goal}
      </p>
    </div>
  );
}

function MetasProgressRing({ achieved, total }: { achieved: number; total: number }) {
  const ringUsed = total > 0 ? Math.min(1, Math.max(0, achieved / total)) : 0;
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative mx-auto h-40 w-40 shrink-0 sm:h-48 sm:w-48">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="9" className={diaryHeroTrackStroke} />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          className={diaryHeroFillStroke}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - ringUsed)}
          style={{ transition: "stroke-dashoffset .5s" }}
        />
      </svg>
      <div className={`absolute inset-0 flex flex-col items-center justify-center ${diaryHeroText}`}>
        <p className="whitespace-nowrap font-display text-[30px] font-medium leading-none tabular-nums sm:text-[36px]">
          {achieved}
          <span className="mx-1 text-[20px] font-medium opacity-90 sm:text-[26px]">/</span>
          {total}
        </p>
        <p className="mt-1.5 font-sans text-[15px] font-normal leading-none sm:text-base">Atingidas</p>
      </div>
    </div>
  );
}

/** Card de metas da semana (dieta + treino). */
export function MetasCard({
  achieved,
  total,
  dietDone,
  dietGoal,
  workoutDone,
  workoutGoal,
  refreshing,
}: {
  achieved: number;
  total: number;
  dietDone: number;
  dietGoal: number;
  workoutDone: number;
  workoutGoal: number;
  refreshing?: boolean;
}) {
  return (
    <section className={cn(diaryHeroCard, "p-7 sm:p-8", refreshing && "opacity-90")} data-tour="metas-hero-card" aria-busy={refreshing}>
      <h2 className={`font-display text-3xl font-medium leading-none sm:text-[2rem] ${diaryHeroText}`}>Metas</h2>
      <div className="mt-7 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:mt-8 sm:gap-5">
        {dietGoal > 0 ? (
          <MetasGoalBar label="Dieta" done={dietDone} goal={dietGoal} />
        ) : (
          <div aria-hidden className="min-w-0" />
        )}
        <MetasProgressRing achieved={achieved} total={total} />
        {workoutGoal > 0 ? (
          <MetasGoalBar label="Treino" done={workoutDone} goal={workoutGoal} />
        ) : (
          <div aria-hidden className="min-w-0" />
        )}
      </div>
    </section>
  );
}

/** Card compacto de peso no diário (abaixo do carrossel). */
export function DiaryWeightCard({
  patientId,
  embedProgressChart,
  patientForChart,
  slidePanel,
}: {
  patientId: string;
  /** Inclui gráfico Progressão do peso no mesmo card (aba Peso). */
  embedProgressChart?: boolean;
  patientForChart?: { id: string; weight_kg: number | null };
  /** Tipografia e espaçamento como as caixas Dieta/Treino do Histórico (só no slide Peso). */
  slidePanel?: boolean;
}) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [priorKg, setPriorKg] = useState<number | null>(null);
  const [chartExpanded, setChartExpanded] = useState(false);
  const canExpandChart = embedProgressChart && !!patientForChart;
  const today = toISODate(new Date());
  useEffect(() => {
    setPriorKg(null);
    setChartExpanded(false);
  }, [patientId, today]);
  const { data: logs, isLoading } = useQuery({
    queryKey: ["weight-logs", patientId, "diary-card"],
    queryFn: async () => {
      const { data, error } = await db
        .from("weight_logs")
        .select("logged_on, weight_kg")
        .eq("patient_id", patientId)
        .gt("weight_kg", 0)
        .order("logged_on", { ascending: false })
        .limit(10);
      if (error) throw error;
      const seen = new Set<string>();
      const unique: { logged_on: string; weight_kg: number }[] = [];
      for (const row of data ?? []) {
        if (seen.has(row.logged_on)) continue;
        seen.add(row.logged_on);
        unique.push({ logged_on: row.logged_on, weight_kg: Number(row.weight_kg) });
        if (unique.length >= 2) break;
      }
      return unique;
    },
  });
  const current = logs?.[0];
  const previousKg =
    priorKg != null && current?.logged_on === today
      ? priorKg
      : logs?.[1]?.weight_kg;
  const save = async () => {
    const value = parseFloat(draft.replace(",", "."));
    if (!(value > 0)) {
      toast.error("Informe o peso");
      return;
    }
    const beforeKg = current?.weight_kg ?? null;
    setBusy(true);
    try {
      const { error } = await db.from("weight_logs").upsert(
        { patient_id: patientId, logged_on: today, weight_kg: value },
        { onConflict: "patient_id,logged_on" },
      );
      if (error) throw error;
      const { data: all } = await db.from("weight_logs").select("logged_on, weight_kg").eq("patient_id", patientId);
      const synced = latestValidWeight(all ?? []);
      if (synced != null) await db.from("patients").update({ weight_kg: synced }).eq("id", patientId);
      if (beforeKg != null) setPriorKg(beforeKg);
      setDraft("");
      toast.success("Peso registrado");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["weight-logs", patientId] }),
        qc.invalidateQueries({ queryKey: ["weight-logs", patientId, "diary-card"] }),
        qc.invalidateQueries({ queryKey: ["weight-goal", patientId] }),
        qc.invalidateQueries({ queryKey: ["diary-patient-metas", patientId] }),
        qc.invalidateQueries({ queryKey: ["weight-history", patientId] }),
        qc.invalidateQueries({ queryKey: ["my-patient"] }),
        qc.invalidateQueries({ queryKey: ["patients"] }),
        qc.invalidateQueries({ queryKey: ["patient"] }),
      ]);
    } catch {
      toast.error("Não foi possível salvar o peso");
    } finally {
      setBusy(false);
    }
  };
  const cardShell = slidePanel ? diaryPesoPanelCard : diaryWeightCard;
  const cardPad = slidePanel ? "px-5 py-4" : "";
  if (isLoading) {
    return (
      <section
        className={cn(cardShell, cardPad, "min-h-[6.5rem] animate-pulse")}
        aria-busy="true"
        aria-label="Carregando peso"
        data-tour="peso-card"
      />
    );
  }
  const weightHeader = (
    <>
      <p className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className={cn(slidePanel ? diaryPesoPanelTitle : "font-display text-sm font-normal text-ink dark:text-[#F5F1E8]")}>Peso</span>
        <span className={cn("font-display font-medium tabular-nums text-ink dark:text-[#F5F1E8]", slidePanel ? "text-lg" : "text-base")}>
          {current ? `${formatWeightKg(current.weight_kg)} kg` : "—"}
        </span>
        {current && (
          <span className={cn("font-sans text-xs font-normal", diaryWeightMuted)}>({brWeightDate(current.logged_on)})</span>
        )}
      </p>
      {previousKg != null && (
        <p className={cn("shrink-0 text-right font-sans text-xs font-normal tabular-nums", diaryWeightAccent)}>
          Anterior: {formatWeightKg(previousKg)} kg
        </p>
      )}
    </>
  );
  return (
    <section className={cn(cardShell, cardPad)} data-tour="peso-card">
      {canExpandChart ? (
        <button
          type="button"
          className="flex min-w-0 w-full items-center gap-2 rounded-lg text-left transition-colors hover:bg-[#4e5e59]/[0.07] dark:hover:bg-[#51322c]/25 -mx-0.5 px-0.5 py-0.5"
          aria-expanded={chartExpanded}
          aria-controls="diary-weight-progress-chart"
          aria-label={chartExpanded ? "Recolher progressão do peso" : "Expandir progressão do peso"}
          onClick={() => setChartExpanded((open) => !open)}
        >
          <div className="flex min-w-0 flex-1 items-center justify-between gap-3">{weightHeader}</div>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-[#4e5e59] transition-transform duration-200 dark:text-[#965d52]",
              chartExpanded && "rotate-180",
            )}
            aria-hidden
          />
        </button>
      ) : (
        <div className="flex min-w-0 items-center justify-between gap-3">{weightHeader}</div>
      )}
      <form
        className="mt-4 flex min-w-0 items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <input
          aria-label="Peso em quilogramas"
          className={diaryWeightField}
          disabled={busy}
          inputMode="decimal"
          placeholder="Kg"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-[#1D473B] px-5 font-sans text-sm font-normal text-[#F5F1E8] disabled:opacity-50 dark:bg-[#F25830] dark:text-[#191919]"
        >
          Salvar
        </button>
      </form>
      {canExpandChart && chartExpanded && patientForChart && (
        <div className="min-w-0" id="diary-weight-progress-chart">
          <WeightChart patient={patientForChart} diary inSlide embedded />
        </div>
      )}
    </section>
  );
}

function DiaryMetaCheck({ status }: { status: DiaryMetaStatus }) {
  const box = "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border";
  if (status === "done") {
    return (
      <span className={cn(box, "border-[#1D473B] bg-[#1D473B] dark:border-[#F25830] dark:bg-[#F25830]")}>
        <Check className="h-3.5 w-3.5 text-[#F5F1E8] dark:text-[#191919]" strokeWidth={3} aria-hidden />
      </span>
    );
  }
  return <span className={cn(box, "border-[#4e5e59]/70 bg-transparent dark:border-[#51322c]")} aria-hidden />;
}

function DiaryMetaRow({ meta }: { meta: DiaryPatientMeta }) {
  const failed = meta.status === "failed";
  const undone = meta.status !== "done";
  const period =
    meta.period === "dia" ? "(dia)" : meta.period === "semana" ? "(semana)" : "(mês)";
  return (
    <li className="flex items-start gap-3 py-2">
      <DiaryMetaCheck status={meta.status} />
      <p
        className={cn(
          "min-w-0 flex-1 font-sans text-sm font-normal leading-snug",
          failed &&
            "text-[#4e5e59] line-through opacity-50 decoration-[#4e5e59] decoration-solid dark:text-[#965d52] dark:decoration-[#51322c]",
          undone && !failed && "text-ink dark:text-[#F5F1E8]",
          meta.status === "done" && "text-ink dark:text-[#F5F1E8]",
        )}
      >
        {meta.text}{" "}
        <span className={cn("whitespace-nowrap font-sans font-normal", diaryWeightAccent)}>{period}</span>
      </p>
    </li>
  );
}

type DiaryPatientMetasInput = {
  patientId: string;
  date: string;
  serviceType?: string | null;
  diet: (DiaryDietGuidelines & { target_fat?: number | null }) | null;
  consumedToday: Macros;
  mealsCount: number;
  todayWaterMl: number;
  waterGoalMl: number;
  weightKg: number | null;
  weightGoals: {
    weight_goal_target_kg: number | null;
    weight_goal_weekly_kg: number | null;
  };
};

function diaryPatientMetasQueryKey(input: DiaryPatientMetasInput) {
  const monday = weekStart(input.date);
  const monthStart = `${input.date.slice(0, 7)}-01`;
  const { consumedToday, weightGoals, diet } = input;
  return [
    "diary-patient-metas",
    input.patientId,
    monday,
    input.date,
    monthStart,
    input.serviceType ?? "",
    input.mealsCount,
    input.todayWaterMl,
    input.waterGoalMl,
    input.weightKg,
    weightGoals.weight_goal_target_kg,
    weightGoals.weight_goal_weekly_kg,
    consumedToday.kcal,
    consumedToday.carbs,
    consumedToday.protein,
    consumedToday.fat,
    Number(diet?.target_fat ?? 0),
  ] as const;
}

function useDiaryPatientMetas(input: DiaryPatientMetasInput) {
  const {
    patientId,
    date,
    serviceType,
    diet,
    consumedToday,
    mealsCount,
    todayWaterMl,
    waterGoalMl: waterGoal,
    weightKg,
    weightGoals,
  } = input;
  const monday = weekStart(date);
  const monthStart = `${date.slice(0, 7)}-01`;
  return useQuery({
    enabled: !!patientId,
    queryKey: diaryPatientMetasQueryKey(input),
    queryFn: async () => {
      const [meals, workouts, weights, coachMetaRes] = await Promise.all([
        db.from("daily_meal_logs").select("log_date").eq("patient_id", patientId).gte("log_date", monday).lte("log_date", date),
        db.from("workout_logs").select("log_date").eq("patient_id", patientId).gte("log_date", monday).lte("log_date", date),
        db.from("weight_logs").select("logged_on, weight_kg").eq("patient_id", patientId).gte("logged_on", monthStart).lte("logged_on", date).order("logged_on"),
        db.from("patient_diary_metas").select("id, category, period, body, sort_order").eq("patient_id", patientId).order("sort_order").order("created_at"),
      ]);
      if (meals.error) throw meals.error;
      if (workouts.error) throw workouts.error;
      if (weights.error) throw weights.error;
      if (coachMetaRes.error && !isMissingCoachGoalsTableError(coachMetaRes.error)) throw coachMetaRes.error;
      const mealLogCountByDate: Record<string, number> = {};
      for (const row of meals.data ?? []) {
        mealLogCountByDate[row.log_date] = (mealLogCountByDate[row.log_date] ?? 0) + 1;
      }
      const monthRows = (weights.data ?? []).filter((r) => Number(r.weight_kg) > 0);
      const firstMonth = monthRows[0] ? Number(monthRows[0].weight_kg) : null;
      const monthWeightDeltaKg =
        weightKg != null && firstMonth != null ? weightKg - firstMonth : null;
      const auto = buildDiaryPatientMetas({
        today: date,
        serviceType,
        weightKg,
        weightGoalTargetKg: weightGoals.weight_goal_target_kg,
        weightGoalWeeklyKg: weightGoals.weight_goal_weekly_kg,
        monthWeightDeltaKg,
        waterGoalMl: waterGoal,
        todayWaterMl,
        todayFatG: consumedToday.fat,
        fatTargetG: Number(diet?.target_fat ?? 0) || 0,
        plannedMealsPerDay: mealsCount,
        mealLogCountByDate,
        workoutDates: (workouts.data ?? []).map((r: { log_date: string }) => r.log_date),
      });
      const coachRows = coachMetaRes.error ? [] : ((coachMetaRes.data ?? []) as PatientDiaryMetaRow[]);
      const coachItems = coachMetasToDiaryItems(coachRows);
      return mergeDiaryPatientMetas(auto, {
        dieta: coachItems.filter((m) => m.category === "dieta"),
        treino: coachItems.filter((m) => m.category === "treino"),
      });
    },
  });
}

function DiaryMetasPanel({
  patientId,
  date,
  serviceType,
  diet,
  consumedToday,
  mealsCount,
  todayWaterMl,
  waterGoalMl: waterGoal,
  weightKg,
  weightGoals,
}: {
  patientId: string;
  date: string;
  serviceType?: string | null;
  diet: DiaryDietGuidelines & { target_fat?: number | null };
  consumedToday: Macros;
  mealsCount: number;
  todayWaterMl: number;
  waterGoalMl: number;
  weightKg: number | null;
  weightGoals: {
    weight_goal_target_kg: number | null;
    weight_goal_weekly_kg: number | null;
  };
}) {
  const [tab, setTab] = useState<"dieta" | "treino">(() => {
    const g = weeklyMetasGoals(serviceType);
    return g.dietGoal === 0 && g.workoutGoal > 0 ? "treino" : "dieta";
  });
  const pill = (active: boolean) =>
    cn("h-10 flex-1 rounded-full font-sans text-sm font-normal transition-colors", active ? diaryPillActive : diaryPillIdle);
  const { data, isPending, isFetching } = useDiaryPatientMetas({
    patientId,
    date,
    serviceType,
    diet,
    consumedToday,
    mealsCount,
    todayWaterMl,
    waterGoalMl: waterGoal,
    weightKg,
    weightGoals,
  });
  const goals = data ?? { dieta: [], treino: [] };
  const list = tab === "dieta" ? goals.dieta : goals.treino;
  const showTreino = weeklyMetasGoals(serviceType).workoutGoal > 0;
  const showDieta = weeklyMetasGoals(serviceType).dietGoal > 0 || goals.dieta.length > 0;

  if (isPending && !data) {
    return <div className="min-h-[6rem] animate-pulse rounded-lg bg-muted/30" aria-busy="true" aria-label="Carregando metas" />;
  }

  return (
    <div className="space-y-4">
      {(showDieta && showTreino) ? (
        <div className="flex gap-2">
          <button type="button" className={pill(tab === "dieta")} onClick={() => setTab("dieta")}>
            Dieta
          </button>
          <button type="button" className={pill(tab === "treino")} onClick={() => setTab("treino")}>
            Treino
          </button>
        </div>
      ) : null}
      {list.length ? (
        <ul className={cn("divide-y divide-[#4e5e59]/40 dark:divide-[#51322c]", isFetching && "opacity-80")} aria-busy={isFetching}>
          {list.map((meta) => (
            <DiaryMetaRow key={meta.id} meta={meta} />
          ))}
        </ul>
      ) : (
        <p className={cn("font-sans text-sm", diaryWeightMuted)}>
          {tab === "treino" ? "Nenhuma meta de treino configurada." : "Nenhuma meta de dieta configurada."}
        </p>
      )}
    </div>
  );
}

function DiaryCollapsiblePanel({
  title,
  panelId,
  children,
  defaultOpen,
  pesoSlide,
}: {
  title: string;
  panelId: string;
  children: ReactNode;
  defaultOpen?: boolean;
  /** Visual alinhado às caixas Dieta/Treino do Histórico (slide Peso). */
  pesoSlide?: boolean;
}) {
  const [contentReady, setContentReady] = useState(Boolean(defaultOpen));
  const lazyMount = Boolean(pesoSlide);
  return (
    <Accordion
      type="single"
      collapsible
      defaultValue={defaultOpen ? panelId : undefined}
      onValueChange={(value) => {
        if (lazyMount && value === panelId) setContentReady(true);
      }}
      className={cn(pesoSlide ? diaryPesoPanelCard : diaryWeightCard, "!py-0")}
    >
      <AccordionItem value={panelId} className="border-0">
        <AccordionTrigger
          className={cn(
            "font-normal hover:no-underline",
            pesoSlide ? "px-5 py-4 [&>svg]:h-5 [&>svg]:w-5" : "py-2.5",
            diaryPanelChevron,
          )}
        >
          <span className={pesoSlide ? diaryPesoPanelTitle : diaryPanelTitle}>{title}</span>
        </AccordionTrigger>
        <AccordionContent className={cn("space-y-3 pt-0", pesoSlide ? "px-5 pb-5" : "pb-3")}>
          <div className={diaryPanelDivider} />
          {!lazyMount || contentReady ? children : null}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

const diaryGuidelineFieldKeys = diaryGuidelineKeys.map(([key]) => key);

function diaryGuidelinePill(active: boolean) {
  return cn("h-10 flex-1 rounded-full font-sans text-sm font-normal transition-colors", active ? diaryPillActive : diaryPillIdle);
}

export function DiaryPesoMetasCard({
  patientId,
  date,
  serviceType,
  diet,
  consumedToday,
  mealsCount,
  todayWaterMl,
  waterGoalMl,
  weightKg,
  weightGoals,
}: DiaryPatientMetasInput) {
  return (
    <DiaryCollapsiblePanel title="Metas" panelId="peso-metas" pesoSlide>
      <div data-tour="metas-card" className="[&_li_p]:text-base [&_li_p]:leading-snug">
        <DiaryMetasPanel
          patientId={patientId}
          date={date}
          serviceType={serviceType}
          diet={diet ?? {}}
          consumedToday={consumedToday}
          mealsCount={mealsCount}
          todayWaterMl={todayWaterMl}
          waterGoalMl={waterGoalMl}
          weightKg={weightKg}
          weightGoals={weightGoals}
        />
      </div>
    </DiaryCollapsiblePanel>
  );
}

export function DiaryPesoDiretrizesCard({ patientId, diet }: { patientId: string; diet: DiaryDietGuidelines }) {
  const [mode, setMode] = useState<"dieta" | "treino">("dieta");
  const fetchTreino = useServerFn(getPatientTrainingGuidelineItems);
  const { data: treinoData, isLoading: treinoLoading, isFetching: treinoFetching } = useQuery({
    queryKey: ["peso-diretrizes-treino"],
    queryFn: () => fetchTreino(),
    staleTime: 10 * 60_000,
  });
  const { data: coachGuidelines } = useQuery({
    enabled: !!patientId,
    queryKey: ["patient-diary-guidelines", patientId],
    queryFn: async () => {
      const { data, error } = await db
        .from("patient_diary_guidelines")
        .select("id, category, body, sort_order")
        .eq("patient_id", patientId)
        .order("sort_order")
        .order("created_at");
      if (error && !isMissingCoachGoalsTableError(error)) throw error;
      return error ? [] : ((data ?? []) as PatientDiaryGuidelineRow[]);
    },
  });
  const coachBullets = useMemo(() => {
    const dieta: string[] = [];
    const treino: string[] = [];
    for (const row of coachGuidelines ?? []) {
      const bullets = coachGuidelineBullets(row.body);
      if (row.category === "treino") treino.push(...bullets);
      else dieta.push(...bullets);
    }
    return { dieta, treino };
  }, [coachGuidelines]);
  const dietItems = useMemo(
    () => [...dietGuidelineItemsFromFields(diet, diaryGuidelineFieldKeys), ...coachBullets.dieta],
    [diet, coachBullets.dieta],
  );
  const treinoItems = useMemo(() => [...(treinoData?.items ?? []), ...coachBullets.treino], [treinoData?.items, coachBullets.treino]);
  const items = mode === "dieta" ? dietItems : treinoItems;
  const treinoBusy = mode === "treino" && (treinoLoading || treinoFetching) && !treinoData;

  return (
    <DiaryCollapsiblePanel title="Diretrizes" panelId="peso-diretrizes" pesoSlide>
      <div className="space-y-3 [&_li_span]:text-base">
        <div className="flex gap-2">
          <button type="button" className={diaryGuidelinePill(mode === "dieta")} onClick={() => setMode("dieta")}>
            Dieta
          </button>
          <button type="button" className={diaryGuidelinePill(mode === "treino")} onClick={() => setMode("treino")}>
            Treino
          </button>
        </div>
        {treinoBusy ? (
          <p className={cn("font-sans text-sm", diaryWeightMuted)} aria-busy="true">
            Carregando diretrizes de treino…
          </p>
        ) : !diet && mode === "dieta" ? (
          <p className={cn("font-sans text-sm", diaryWeightMuted)}>Nenhum plano ativo para este dia.</p>
        ) : items.length ? (
          <ul className="space-y-3">
            {items.map((text, index) => (
              <li key={`${index}-${text.slice(0, 40)}`} className="flex gap-3">
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#1D473B] dark:bg-[#F25830]" aria-hidden />
                <span className="font-sans text-sm font-normal text-ink dark:text-[#F5F1E8]">{text}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={cn("font-sans text-sm", diaryWeightMuted)}>
            {mode === "dieta"
              ? "Seu nutricionista ainda não publicou diretrizes para este plano."
              : "Seu treinador ainda não publicou diretrizes de treino."}
          </p>
        )}
      </div>
    </DiaryCollapsiblePanel>
  );
}

const diaryBalanceSelectTrigger =
  "h-10 w-full rounded-lg border border-[#4e5e59] bg-[#fdfbf8] font-sans text-sm font-normal text-ink focus:ring-1 focus:ring-ring data-[placeholder]:text-[#4e5e59] dark:border-[#51322c] dark:bg-[#2b2b2b] dark:text-[#F5F1E8] dark:data-[placeholder]:text-[#965d52] [&_svg]:text-[#4e5e59] dark:[&_svg]:text-[#965d52]";

const PESO_NUTRITION_BALANCE_OPTIONS = [
  { key: "peso", label: "Peso" },
  { key: "calorias", label: "Calorias" },
  { key: "carboidratos", label: "Carboidratos" },
  { key: "proteinas", label: "Proteínas" },
  { key: "gorduras", label: "Gorduras" },
] as const;
type PesoNutritionBalanceKey = (typeof PESO_NUTRITION_BALANCE_OPTIONS)[number]["key"];

function diaryNutritionPoints(
  rows: ProgressHistoryRow[],
  valueKey: "kcal" | "burned" | ProgressMacroKey,
  metaKey?: "meta" | "carbsMeta" | "proteinMeta" | "fatMeta",
): DiaryProgressInput[] {
  return rows.map((row) => ({
    date: row.date,
    value: valueKey === "kcal" ? row.kcal ?? row.kcalEst ?? null : valueKey === "burned" ? row.burned || null : row[valueKey] || null,
    meta: metaKey ? row[metaKey] ?? null : null,
  })).filter((p) => p.value != null || p.meta != null);
}

const MACRO_BALANCE: Record<
  "carboidratos" | "proteinas" | "gorduras",
  { macro: ProgressMacroKey; meta: "carbsMeta" | "proteinMeta" | "fatMeta"; title: string; label: string }
> = {
  carboidratos: { macro: "carbs", meta: "carbsMeta", title: "Evolução de carboidratos", label: "Carboidratos (g)" },
  proteinas: { macro: "protein", meta: "proteinMeta", title: "Evolução de proteínas", label: "Proteínas (g)" },
  gorduras: { macro: "fat", meta: "fatMeta", title: "Evolução de gorduras", label: "Gorduras (g)" },
};

function DiaryPesoNutritionBalanceCharts({
  patientId,
  patient,
  balance,
}: {
  patientId: string;
  patient: { id: string; weight_kg: number | null };
  balance: PesoNutritionBalanceKey;
}) {
  const { data, isLoading } = useProgressHistoryData(patientId, 0);
  const rows = data?.rows ?? [];

  if (balance === "peso") {
    return <WeightChart patient={patient} diary inSlide diaryBalanceProgress />;
  }

  if (isLoading) {
    return <div className="min-h-[8rem] animate-pulse rounded-lg bg-muted/30" aria-busy="true" aria-label="Carregando gráfico" />;
  }

  if (balance === "calorias") {
    return (
      <div className="space-y-4">
        <DiaryBalanceProgressChart
          title="Ingestão calórica"
          seriesLabel="Calorias (kcal)"
          points={diaryNutritionPoints(rows, "kcal", "meta")}
          mode="sum"
        />
        <DiaryBalanceProgressChart
          title="Gasto calórico nos treinos"
          seriesLabel="Calorias (kcal)"
          points={diaryNutritionPoints(rows, "burned")}
          mode="sum"
        />
      </div>
    );
  }

  if (balance in MACRO_BALANCE) {
    const spec = MACRO_BALANCE[balance as keyof typeof MACRO_BALANCE];
    return (
      <DiaryBalanceProgressChart
        title={spec.title}
        seriesLabel={spec.label}
        points={diaryNutritionPoints(rows, spec.macro, spec.meta)}
        mode="sum"
      />
    );
  }

  return null;
}

export function DiaryPesoProgressaoCard({
  patientId,
  patient,
}: {
  patientId: string;
  patient: { id: string; weight_kg: number | null };
}) {
  const [mode, setMode] = useState<"dieta" | "treino">("dieta");
  const [balance, setBalance] = useState<PesoNutritionBalanceKey | "">("");
  const pill = (active: boolean) => diaryGuidelinePill(active);

  return (
    <DiaryCollapsiblePanel title="Progressão" panelId="peso-progressao" pesoSlide>
      <div className="space-y-4">
        <div className="flex gap-2">
          <button type="button" className={pill(mode === "dieta")} onClick={() => setMode("dieta")}>
            Dieta
          </button>
          <button type="button" className={pill(mode === "treino")} onClick={() => setMode("treino")}>
            Treino
          </button>
        </div>
        {mode === "dieta" ? (
          <div className="space-y-3">
            <p className="font-display text-sm font-medium text-[#1D473B] dark:text-[#F25830]">Balanço nutricional</p>
            <Select
              value={balance || undefined}
              onValueChange={(value) => setBalance(value as PesoNutritionBalanceKey)}
            >
              <SelectTrigger className={diaryBalanceSelectTrigger} aria-label="Balanço nutricional">
                <SelectValue placeholder="Seleção" />
              </SelectTrigger>
              <SelectContent className="border-[#4e5e59] bg-[#fdfbf8] font-sans dark:border-[#51322c] dark:bg-[#2b2b2b]">
                {PESO_NUTRITION_BALANCE_OPTIONS.map((option) => (
                  <SelectItem
                    key={option.key}
                    value={option.key}
                    className="font-sans text-sm text-ink focus:bg-muted dark:text-[#F5F1E8]"
                  >
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {balance ? <DiaryPesoNutritionBalanceCharts patientId={patientId} patient={patient} balance={balance} /> : null}
          </div>
        ) : (
          <div className="min-w-0 [&_h3]:hidden [&_section_.grid_button]:h-10 [&_section_.grid_button]:rounded-full [&_section_.grid_button]:font-sans [&_section_.grid_button]:text-sm [&_section_button.bg-primary]:bg-[#1D473B] [&_section_button.bg-primary]:text-[#F5F1E8] dark:[&_section_button.bg-primary]:bg-[#F25830] dark:[&_section_button.bg-primary]:text-[#191919] [&_section]:space-y-3 [&_section]:rounded-none [&_section]:border-0 [&_section]:p-0 [&_select]:rounded-lg [&_select]:border-[#4e5e59] [&_select]:bg-[#fdfbf8] dark:[&_select]:border-[#51322c] dark:[&_select]:bg-[#2b2b2b]">
            <WorkoutProgress patientId={patientId} embedDiaryPeso />
          </div>
        )}
      </div>
    </DiaryCollapsiblePanel>
  );
}

function DiaryDiretrizesBody({ diet }: { diet: DiaryDietGuidelines }) {
  const fields = diaryGuidelineKeys.filter(([key]) => diet?.[key]);
  if (!diet) {
    return <p className={cn("font-sans text-sm", diaryWeightMuted)}>Nenhum plano ativo para este dia.</p>;
  }
  if (!fields.length) {
    return <p className={cn("font-sans text-sm", diaryWeightMuted)}>Seu nutricionista ainda não publicou diretrizes para este plano.</p>;
  }
  return (
    <div className="space-y-4">
      {fields.map(([key, label], index) => (
        <div key={key} className={index < fields.length - 1 ? "space-y-2 pb-4 after:block after:h-px after:rounded-full after:bg-[#4e5e59] after:content-[''] dark:after:bg-[#51322c]" : "space-y-2"}>
          <p className="font-display text-sm font-medium text-[#1D473B] dark:text-[#F25830]">{label}</p>
          <RichTextView value={diet[key] ?? ""} />
        </div>
      ))}
    </div>
  );
}

function DiaryProgressBody({ patientId }: { patientId: string }) {
  const [mode, setMode] = useState<"dieta" | "treino">("dieta");
  const pill = (active: boolean) =>
    cn(
      "h-10 flex-1 rounded-full font-sans text-sm font-normal transition-colors",
      active ? diaryPillActive : diaryPillIdle,
    );
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <button type="button" className={pill(mode === "dieta")} onClick={() => setMode("dieta")}>
          Dieta
        </button>
        <button type="button" className={pill(mode === "treino")} onClick={() => setMode("treino")}>
          Treino
        </button>
      </div>
      {mode === "dieta" ? (
        <DiaryDietProgressCharts patientId={patientId} />
      ) : (
        <div className="min-w-0 [&_h3]:hidden [&_section_.grid_button]:h-10 [&_section_.grid_button]:rounded-full [&_section_.grid_button]:font-sans [&_section_.grid_button]:text-sm [&_section_button.bg-primary]:bg-[#1D473B] [&_section_button.bg-primary]:text-[#F5F1E8] dark:[&_section_button.bg-primary]:bg-[#F25830] dark:[&_section_button.bg-primary]:text-[#191919] [&_section]:space-y-3 [&_section]:rounded-none [&_section]:border-0 [&_section]:p-0 [&_select]:rounded-lg [&_select]:border-[#4e5e59] [&_select]:bg-[#fdfbf8] dark:[&_select]:border-[#51322c] dark:[&_select]:bg-[#2b2b2b]">
          <WorkoutProgress patientId={patientId} />
        </div>
      )}
    </div>
  );
}

type DiaryDietPanel = DiaryDietGuidelines & { target_fat?: number | null };

export function DiaryStudentPanels({
  patientId,
  date,
  serviceType,
  diet,
  consumedToday,
  mealsCount,
  todayWaterMl,
  waterGoalMl,
  weightKg,
  weightGoals,
}: {
  patientId: string;
  date: string;
  serviceType?: string | null;
  diet: DiaryDietPanel | null;
  consumedToday: Macros;
  mealsCount: number;
  todayWaterMl: number;
  waterGoalMl: number;
  weightKg: number | null;
  weightGoals: {
    weight_goal_target_kg: number | null;
    weight_goal_weekly_kg: number | null;
  };
}) {
  return (
    <div className="space-y-3">
      <DiaryCollapsiblePanel title="Metas" panelId="metas">
        <DiaryMetasPanel
            patientId={patientId}
            date={date}
            serviceType={serviceType}
            diet={diet}
            consumedToday={consumedToday}
            mealsCount={mealsCount}
            todayWaterMl={todayWaterMl}
            waterGoalMl={waterGoalMl}
            weightKg={weightKg}
            weightGoals={weightGoals}
          />
      </DiaryCollapsiblePanel>
      <DiaryCollapsiblePanel title="Diretrizes" panelId="diretrizes">
        <DiaryDiretrizesBody diet={diet} />
      </DiaryCollapsiblePanel>
      <DiaryCollapsiblePanel title="Progressão" panelId="progressao">
        <DiaryProgressBody patientId={patientId} />
      </DiaryCollapsiblePanel>
    </div>
  );
}

/** Metas da semana (segunda → dia selecionado) com dados do paciente. */
export function WeeklyMetasCard({
  emptyAsMessage = false,
  ...input
}: DiaryPatientMetasInput & { emptyAsMessage?: boolean }) {
  const { data: metas, isPending, isFetching } = useDiaryPatientMetas(input);
  const data = metas ? diaryMetasCarouselStats(metas) : null;
  if ((isPending && !metas) || !data) {
    return emptyAsMessage ? (
      <div className="min-h-[4rem] animate-pulse rounded-lg bg-muted/30" aria-busy="true" aria-label="Carregando metas da semana" />
    ) : (
      <section className={cn(diaryHeroCard, "animate-pulse")} aria-busy="true" aria-label="Carregando metas da semana" />
    );
  }
  if (data.total === 0) {
    return emptyAsMessage ? (
      <p className={cn("font-sans text-sm", diaryWeightMuted)}>Nenhuma meta configurada para esta semana.</p>
    ) : null;
  }
  return (
    <MetasCard
      achieved={data.achieved}
      total={data.total}
      dietDone={data.dietDone}
      dietGoal={data.dietGoal}
      workoutDone={data.workoutDone}
      workoutGoal={data.workoutGoal}
      refreshing={isFetching && !isPending}
    />
  );
}

/** Resumo semanal de treinos na aba Treinos, no visual da caixa de Água. */
export function TreinosWeekCard({ done, goal }: { done: number; goal: number }) {
  const pct = goal > 0 ? Math.min(100, (done / goal) * 100) : 0;
  return (
    <section className={diaryHeroCard} data-tour="treinos-week">
      <h2 className={`font-display text-2xl font-medium leading-none ${diaryHeroText}`}>Treinos</h2>
      <p className={`mt-6 font-display text-5xl font-medium leading-none tabular-nums ${diaryHeroText}`}>{done} / {goal}</p>
      <p className={`mt-2 font-sans text-sm font-normal ${diaryHeroText}`}>Na semana</p>
      <div className={`mt-3 h-2.5 rounded-full ${diaryHeroTrack}`}>
        <div className={`h-2.5 rounded-full transition-all ${diaryHeroFill}`} style={{ width: `${pct}%` }} />
      </div>
    </section>
  );
}

export function WeeklyTreinosCard({ patientId, date, serviceType }: { patientId: string; date: string; serviceType?: string | null }) {
  const goal = weeklyMetasGoals(serviceType).workoutGoal;
  const monday = weekStart(date);
  const { data: done, isLoading } = useQuery({
    enabled: goal > 0,
    queryKey: ["week-treinos", patientId, monday, date],
    queryFn: async () => {
      const { data, error } = await db
        .from("workout_logs")
        .select("log_date")
        .eq("patient_id", patientId)
        .gte("log_date", monday)
        .lte("log_date", date);
      if (error) throw error;
      return new Set((data ?? []).map((row: { log_date: string }) => row.log_date)).size;
    },
  });
  if (goal <= 0) return null;
  if (isLoading || done == null) {
    return <section className={cn(diaryHeroCard, "min-h-[9.5rem] animate-pulse")} aria-busy="true" aria-label="Carregando treinos da semana" />;
  }
  return <TreinosWeekCard done={done} goal={goal} />;
}

export function SummaryPanel({ consumed, burned, target }: { consumed: Macros; burned: number; target: Partial<Macros> }) {
  const goal = Number(target.kcal ?? 0);
  const rest = remainingKcal(goal, consumed.kcal, burned);
  const bars: [string, number, number][] = [
    ["Proteínas", consumed.protein, Number(target.protein ?? 0)],
    ["Carboidratos", consumed.carbs, Number(target.carbs ?? 0)],
    ["Gorduras", consumed.fat, Number(target.fat ?? 0)],
  ];
  return (
    <div className={diaryHeroCard}>
      <h2 className={`font-display text-2xl font-medium leading-none ${diaryHeroText}`}>Dieta</h2>
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4">
        <SideStat value={consumed.kcal} label="Consumidas" />
        <RemainingRing rest={rest} available={goal + burned} />
        <SideStat value={burned} label="Gastas" />
      </div>
      <div className="mt-5 grid grid-cols-3 gap-3 sm:gap-5">
        {bars.map(([label, v, t]) => (
          <div key={label} className="min-w-0">
            <p className={`truncate font-sans text-[13px] font-normal ${diaryHeroText}`}>{label}</p>
            <div className={`mt-1.5 h-2.5 rounded-full ${diaryHeroTrack}`}>
              <div className={`h-2.5 rounded-full transition-all ${diaryHeroFill}`} style={{ width: `${t ? Math.min(100, (v / t) * 100) : 0}%` }} />
            </div>
            <p className={`mt-1.5 font-display text-sm font-medium tabular-nums ${diaryHeroText}`}>{fmt(v)} / {fmt(t)}g</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export const toItems = (list: PlanItem[]): LogItem[] => toLogItems(list);

export async function saveLog(patientId: string, date: string, mealId: string, mealName: string, source: string, items: LogItem[]) {
  const t = sumMacros(items);
  await db.from("daily_meal_logs").delete().eq("patient_id", patientId).eq("log_date", date).eq("meal_id", mealId);
  const { error } = await db.from("daily_meal_logs").insert({ patient_id: patientId, log_date: date, meal_id: mealId, meal_name: mealName, source, items, ...t });
  if (error) throw error;
}

export function MealCheckIn({ patientId, date, meal, log, onRegister, allowSubstitute = true }: {
  patientId: string; date: string; log?: MealLog | undefined; onRegister?: (items: LogItem[]) => Promise<void>; allowSubstitute?: boolean;
  meal: { id: string; name: string; meal_items: PlanItem[]; options: { id: string; name?: string | null; notes?: string | null; meal_items: PlanItem[] }[]; meal_snack_options?: SnackLink[] | null };
}) {
  const refresh = useRefresh(patientId, date);
  const register = async (source: string, items: LogItem[]) => {
    if (onRegister) { if (!items.some((i) => !i.omitted)) { toast.error("Adicione ao menos um alimento"); return; } await onRegister(items); return; }
    try { await saveLog(patientId, date, meal.id, meal.name, source, items); toast.success("Refeição registrada"); refresh(); }
    catch (e) { toast.error((e as Error).message); }
  };
  const undo = async () => {
    const { error } = await db.from("daily_meal_logs").delete().eq("id", log!.id);
    if (error) toast.error(error.message); else refresh();
  };
  const [creatingOption, setCreatingOption] = useState(false);
  const [foodPickerOpen, setFoodPickerOpen] = useState(false);
  const [baseOverride, setBaseOverride] = useState<PlanItem[] | null>(null);
  const plan = baseOverride ?? meal.meal_items.filter((i) => i.foods);
  const [choices, setChoices] = useState(() => plan.map((i) => ({ eaten: true, grams: String(Number(i.grams)) })));
  const [activeOption, setActiveOption] = useState<string | null>(null);
  const [prep, setPrep] = useState<string | null>(null);
  const replaceBase = (next: PlanItem[], option: string | null = null) => { setActiveOption(option); setBaseOverride(next); setChoices(next.map((i) => ({ eaten: true, grams: String(Number(i.grams)) }))); setSwaps({}); setAdded([]); };
  const [added, setAdded] = useState<number[]>([]);
  const addFood = (f: Food, g: number) => { setAdded((a) => [...a, plan.length]); setBaseOverride([...plan, { foods: f, grams: g }]); setChoices((c) => [...c, { eaten: true, grams: String(Math.round(g)) }]); };
  const adjusted = adjustedLogItems(plan.map((i, k) => ({ food: i.foods!, plannedGrams: Number(i.grams), grams: Number(choices[k]?.grams.replace(",", ".")) || 0, eaten: choices[k]?.eaten ?? true })));
  const [swaps, setSwaps] = useState<Record<number, LogItem>>({});
  const finalItems = adjusted.map((a, k) => {
    const sw = swaps[k];
    if (added.includes(k)) { const { planned_grams: _p, ...rest } = a; return rest; }
    if (!sw) return a;
    const c = choices[k]!; const g = Number(c.grams.replace(",", ".")) || 0;
    return { ...rescaleLoggedItem(sw, c.eaten ? g : 0), replaces: plan[k]!.foods!.name, planned_grams: a.planned_grams, ...(c.eaten ? {} : { omitted: true as const }) };
  });
  const adjTotal = sumMacros(finalItems);
  const changed = added.length > 0 || Object.keys(swaps).length > 0 || adjusted.some((a) => a.omitted || a.grams !== a.planned_grams);
  const setChoice = (k: number, patch: Partial<{ eaten: boolean; grams: string }>) => setChoices((c) => c.map((x, j) => (j === k ? { ...x, ...patch } : x)));
  const [showOptions, setShowOptions] = useState(false);
  if (log) {
    return (
      <div className="flex justify-end pt-1">
        <button type="button" onClick={undo} aria-label="Desfazer registro" className="text-[#1D473B] dark:text-[#F25830]">
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round"><path d="M7.5 6 3.75 9.75 7.5 13.5" /><path d="M3.75 9.75h11.6a5.4 5.4 0 0 1 0 10.8H8.8" /></svg>
        </button>
      </div>
    );
  }
  const startNewOption = () => {
    replaceBase([], "Nova opção");
    setPrep(null);
    setCreatingOption(true);
    setShowOptions(false);
    setFoodPickerOpen(true);
  };
  const line = "border-[#4e5e59] dark:border-[#51322c]";
  const muted = "text-[#4e5e59] dark:text-[#51322c]";
  const smallBtn = "inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-[#F5F1E8] px-2.5 py-1.5 font-sans text-xs text-[#1D473B] shadow-sm dark:bg-black dark:text-white";
  return (
    <div className="space-y-4">
    {plan.length > 0 && (
      <div>
        {plan.map((i, k) => {
          const c = choices[k]!; const a = adjusted[k]!;
          return (
            <div key={k} className={`border-b py-3.5 ${line}`}>
            <div className={"flex items-center gap-3 text-sm" + (c.eaten ? "" : ` ${muted}`)}>
              <button type="button" role="checkbox" aria-checked={c.eaten} aria-label={`Consumi ${i.foods!.name}`} onClick={() => setChoice(k, { eaten: !c.eaten })}
                className={"flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 " + (c.eaten ? "border-[#1D473B] bg-[#1D473B] text-white dark:border-[#F25830] dark:bg-[#F25830] dark:text-black" : "border-[#4e5e59]/50 bg-transparent dark:border-[#51322c]/50")}>
                {c.eaten && <Check className="h-4 w-4" strokeWidth={3} />}
              </button>
              <span className="min-w-0 flex-1 leading-tight">
                <span className={"relative inline font-sans " + (c.eaten ? "text-foreground" : "opacity-50")}>{swaps[k]?.name ?? i.foods!.name}
                  {!c.eaten && <span aria-hidden className="absolute inset-x-0 top-1/2 h-[1.5px] -translate-y-1/2 rounded-full bg-[#4e5e59] dark:bg-[#51322c]" />}
                </span>
                <span className={"block font-display text-[11px] " + (c.eaten ? "text-[#1D473B] dark:text-[#F25830]" : "opacity-50")}>Item</span>
                {swaps[k] && <span className="block font-sans text-[11px] text-muted-foreground/70">Original: {i.foods!.name} <button type="button" className="underline" onClick={() => { setSwaps((m) => { const n = { ...m }; delete n[k]; return n; }); setChoice(k, { grams: String(Number(i.grams)) }); }}>desfazer</button></span>}
              </span>
              <div className={"flex items-center gap-1.5" + (c.eaten ? "" : " opacity-50")}>
                <Input className="h-9 w-16 shrink-0 rounded-lg border-[#4e5e59] bg-[#fdfbf8] text-center font-sans text-foreground dark:border-[#51322c] dark:bg-[#2b2b2b]" inputMode="decimal" disabled={!c.eaten} value={c.grams} onChange={(e) => setChoice(k, { grams: e.target.value })} onFocus={(e) => e.target.select()} aria-label={`Gramas de ${i.foods!.name}`} />
                <span className={"font-sans text-xs " + (c.eaten ? "text-[#1D473B] dark:text-[#F25830]" : "")}>g</span>
              </div>
              <span className={"font-display [&_button]:font-display [&_button]:text-sm " + (c.eaten ? "[&_button]:text-[#1D473B] dark:[&_button]:text-[#F25830]" : "pointer-events-none opacity-50")}>
                <SubstituteDialog patientId={patientId} food={i.foods!} grams={Number(i.grams)} triggerClassName="font-display text-sm" onPick={(f, g) => { setSwaps((m) => ({ ...m, [k]: { food_id: f.id, name: f.name, grams: g, ...macrosFor(f, g) } })); setChoice(k, { eaten: true, grams: String(Math.round(g)) }); }} />
              </span>
            </div>
            {(i.notes || (c.eaten && a.grams !== a.planned_grams)) && (
              <p className="ml-9 mt-1 text-xs text-muted-foreground">
                {i.notes && <span className="italic">Obs.: {i.notes} </span>}
                {c.eaten && a.grams !== a.planned_grams && <span className="text-accent">Planejado: {fmt(a.planned_grams)}g</span>}
              </p>
            )}
            </div>
          );
        })}
        {creatingOption && <div className="space-y-1 pt-2 text-xs text-muted-foreground">{finalItems.filter((item) => !item.omitted).map((item, index) => <p key={`${item.food_id}-${index}`}>{item.name}: {fmt(item.kcal)} kcal · P {fmt(item.protein, 1)}g · C {fmt(item.carbs, 1)}g · G {fmt(item.fat, 1)}g</p>)}</div>}
        {changed && <p className="pt-3 font-sans text-xs text-[#965d52]">Ajustado: <span className="text-[#337d68]">{fmt(adjTotal.kcal)} kcal</span> · P {fmt(adjTotal.protein, 1)}g · C {fmt(adjTotal.carbs, 1)}g · G {fmt(adjTotal.fat, 1)}g</p>}
      </div>
    )}
    <div className="flex items-center justify-between gap-2">
      <SubstituteDialog open={foodPickerOpen} onOpenChange={setFoodPickerOpen} patientId={patientId} label={<><Plus className="h-3.5 w-3.5" />Adicionar alimento</>} onPick={addFood} triggerClassName={smallBtn} />
      <div className="flex flex-col items-end gap-1.5">
      {prep && parseSteps(prep).length > 0 && <PrepStepsDialog title={activeOption ?? meal.name} text={prep} trigger={<button type="button" className="w-full whitespace-nowrap rounded-md bg-[#F25830] px-2.5 py-1.5 font-display text-[11px] text-[#F5F1E8] dark:text-[#191919]">Modo de preparo</button>} />}
      {allowSubstitute && <button type="button" onClick={() => setShowOptions((v) => !v)} className={"w-full whitespace-nowrap rounded-md px-2.5 py-1.5 font-display text-[11px] text-[#F25830] " + (showOptions ? "border border-[#4e5e59] bg-[#F5F1E8] dark:border-[#51322c] dark:bg-[#2b2b2b]" : "bg-[#F5F1E8] shadow-sm dark:bg-black")}>Substituir refeição</button>}
      </div>
    </div>
    {allowSubstitute && (showOptions || creatingOption) && <PatientMealOptions creating={creatingOption} onNew={startNewOption} onSaved={(name) => { setActiveOption(name); setCreatingOption(false); setShowOptions(true); }} patientId={patientId} mealId={meal.id} professionalOptions={meal.options} currentItems={finalItems} snacks={meal.meal_snack_options ?? []} onRegister={register} onSelect={(items, name, preparation) => { setCreatingOption(false); replaceBase(items.map((it) => ({ foods: foodFromLogItem(it), grams: it.grams })), name ?? "substituição"); setPrep(preparation ?? null); setShowOptions(false); }} onOriginal={() => { setCreatingOption(false); setActiveOption(null); setBaseOverride(null); setChoices(meal.meal_items.filter((i) => i.foods).map((i) => ({ eaten: true, grams: String(Number(i.grams)) }))); setSwaps({}); setAdded([]); setPrep(null); setShowOptions(false); }} />}
    <div className="flex flex-wrap items-center gap-2 pt-3">
      <button type="button" data-tour="meal-register" onClick={() => register(activeOption ? `opção: ${activeOption}` : changed ? "ajustada" : "planned", activeOption ? finalItems.map((it) => { const { planned_grams: _p, replaces: _r, ...rest } = it as LogItem; return rest.omitted ? it : rest; }) : finalItems)}
        className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#1D473B] px-5 whitespace-nowrap font-display text-sm text-white dark:bg-[#F25830] dark:text-black sm:flex-none">
        <Check className="h-4 w-4" />Registrar refeição
      </button>
      <CustomLog patientId={patientId} mediaTrigger includePlanned={false} onSave={(items) => register("custom", items)} />
    </div>
    </div>
  );
}

export type DayMeal = { id: string; name: string; meal_items: PlanItem[] };
/** "Dieta 100% hoje": registra todas as refeições principais planejadas do dia. */
export function FullDietToggle({ patientId, date, meals, logs }: { patientId: string; date: string; meals: DayMeal[]; logs: MealLog[] }) {
  const refresh = useRefresh(patientId, date);
  const [busy, setBusy] = useState(false);
  const planned = logs.filter((l) => l.source === "planned" && meals.some((m) => m.id === l.meal_id));
  const done = meals.length > 0 && meals.every((m) => logs.some((l) => l.meal_id === m.id));
  const toggle = async (on: boolean) => {
    setBusy(true);
    try {
      if (on) {
        for (const m of meals) if (!logs.some((l) => l.meal_id === m.id)) await saveLog(patientId, date, m.id, m.name, "planned", toItems(m.meal_items));
        toast.success("Refeições da dieta registradas");
      } else {
        const ids = planned.map((l) => l.id);
        if (ids.length) { const { error } = await db.from("daily_meal_logs").delete().in("id", ids); if (error) throw error; }
        toast.success("Registros automáticos desfeitos");
      }
      refresh();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  if (!meals.length) return null;
  return (
    <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#4e5e59] bg-[#fdfbf8] p-4 dark:border-[#51322c] dark:bg-[#2b2b2b]">
      <label className="flex flex-1 cursor-pointer items-center gap-3 font-display font-normal text-black dark:text-white">
        <input type="checkbox" className="h-5 w-5 cursor-pointer appearance-none rounded border-2 border-black bg-transparent checked:bg-transparent checked:bg-[url('data:image/svg+xml;utf8,<svg%20xmlns=%22http://www.w3.org/2000/svg%22%20viewBox=%220%200%2024%2024%22%20fill=%22none%22%20stroke=%22black%22%20stroke-width=%223%22><path%20d=%22M5%2012l5%205L20%207%22/></svg>')] bg-center bg-no-repeat dark:border-white dark:checked:bg-[url('data:image/svg+xml;utf8,<svg%20xmlns=%22http://www.w3.org/2000/svg%22%20viewBox=%220%200%2024%2024%22%20fill=%22none%22%20stroke=%22white%22%20stroke-width=%223%22><path%20d=%22M5%2012l5%205L20%207%22/></svg>')]" checked={done} disabled={busy} onChange={(e) => toggle(e.target.checked)} />
        Dieta 100%
      </label>
      <Dialog>
        <DialogTrigger asChild>
          <button type="button" aria-label="Como funciona o botão Dieta 100%" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#4e5e59] bg-[#fdfbf8] pr-px font-display text-sm font-bold italic leading-none text-[#1D473B] dark:border-[#51322c] dark:bg-[#2b2b2b] dark:text-[#F25830]">
            i
          </button>
        </DialogTrigger>
        <DialogContent className="max-w-sm [&>button:last-child>svg]:h-6 [&>button:last-child>svg]:w-6">
          <DialogHeader>
            <DialogTitle>Dieta 100%</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Este botão preenche automaticamente todas as refeições do seu dia com base no plano alimentar cadastrado. Se você consumiu algo diferente em alguma refeição, pode ajustar os itens individualmente em cada refeição abaixo.
          </p>
          <DialogClose asChild>
            <Button className="w-full">Entendi</Button>
          </DialogClose>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CustomLogEditor({ patientId, date, log, onUndo, plan = [] }: { patientId: string; date: string; log: MealLog; onUndo: () => void; plan?: PlanItem[] }) {
  const refresh = useRefresh(patientId, date);
  const items = log.items ?? [];
  const [grams, setGrams] = useState(() => items.map((i) => String(i.grams)));
  const editorTouchStart = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => { setGrams((log.items ?? []).map((i) => String(i.grams))); }, [log]);
  const persist = async (next: LogItem[]) => {
    if (!next.length) { onUndo(); return; }
    const { error } = await db.from("daily_meal_logs").update({ items: next, ...sumMacros(next) }).eq("id", log.id);
    if (error) toast.error(error.message); else refresh();
  };
  const commit = (k: number) => {
    const g = Number(grams[k]?.replace(",", "."));
    if (!(g > 0)) { toast.error("Informe a quantidade em gramas"); setGrams(items.map((i) => String(i.grams))); return; }
    if (g === items[k]!.grams) return;
    persist(items.map((it, j) => (j === k ? rescaleLoggedItem(it, g) : it)));
  };
  const groups = items.reduce<{ key: string; entries: { item: LogItem; index: number }[] }[]>((all, item, index) => {
    const key = item.recipe_id ? `recipe-${item.recipe_id}` : `food-${index}`;
    const existing = all.find((group) => group.key === key);
    if (existing) existing.entries.push({ item, index });
    else all.push({ key, entries: [{ item, index }] });
    return all;
  }, []);
  const entry = (item: LogItem, k: number, ingredient = false) => (
    <div key={k} className={`flex items-center gap-2 rounded-lg px-1 py-1 ${ingredient ? "ml-4 text-[13px]" : ""}`}
      onTouchStart={(e) => { const touch = e.changedTouches[0]; if (touch) editorTouchStart.current = { x: touch.clientX, y: touch.clientY }; }}
      onTouchEnd={(e) => { const touch = e.changedTouches[0]; const start = editorTouchStart.current; editorTouchStart.current = null; if (touch && start && start.x - touch.clientX > 70 && Math.abs(start.x - touch.clientX) > Math.abs(start.y - touch.clientY)) void persist(items.filter((_, j) => j !== k)); }}>
      <span className="min-w-0 flex-1"><span className="block truncate">{item.name}</span><span className="text-xs text-muted-foreground">{ingredient ? "Ingrediente" : item.recipe_id ? `Receita · ${item.recipe_name}` : "Item"} · {fmt(item.kcal)} kcal</span></span>
      <Input className="h-8 w-20 text-right" inputMode="decimal" value={grams[k] ?? ""} aria-label={`Gramas de ${item.name}`}
        onChange={(e) => setGrams((s) => s.map((x, j) => (j === k ? e.target.value : x)))}
        onBlur={() => commit(k)} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
      <span className="text-xs text-muted-foreground">g</span>
      <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={`Excluir ${item.name}`} onClick={() => persist(items.filter((_, j) => j !== k))}><Trash2 className="h-4 w-4" /></Button>
    </div>
  );
  return (
    <div className="space-y-2 rounded-lg bg-secondary p-3 text-sm">
      <div className="space-y-2">
        {groups.map((group) => {
          const first = group.entries[0]!.item;
          if (!first.recipe_id) return group.entries.map(({ item, index }) => entry(item, index));
          const recipeItems = group.entries.map(({ item }) => item);
          const total = sumMacros(recipeItems);
          return (
            <details key={group.key} className="rounded-lg border bg-card/50 p-2" open>
              <summary className="flex cursor-pointer list-none items-center gap-2 font-medium">
                <ChevronDown className="h-4 w-4" /><span className="flex-1">{first.recipe_name}</span><span className="text-xs text-accent">{fmt(total.kcal)} kcal</span>
              </summary>
              <div className="mt-1 divide-y">{group.entries.map(({ item, index }) => entry(item, index, true))}</div>
              <div className="ml-4 flex flex-wrap gap-2 border-t py-2">
                <CustomLog patientId={patientId} media={false} includePlanned={false} label="Adicionar alimento" onSave={(more) => persist([...items, ...withRecipe(more, { id: first.recipe_id!, name: first.recipe_name ?? "Receita", preparation: first.recipe_preparation })])} />
                <PrepStepsDialog title={first.recipe_name ?? "Modo de preparo"} text={first.recipe_preparation} trigger={<Button size="sm" variant="ghost">Modo de preparo</Button>} />
              </div>
              <p className="ml-4 pb-1 text-xs text-muted-foreground">P {fmt(total.protein, 1)}g · C {fmt(total.carbs, 1)}g · G {fmt(total.fat, 1)}g</p>
            </details>
          );
        })}
      </div>
      {plan.some((p) => p.foods && !items.some((it) => it.food_id === p.foods!.id)) && (
        <div className="border-t pt-2">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-accent">Refeição original</p>
          {plan.filter((p) => p.foods && !items.some((it) => it.food_id === p.foods!.id)).map((p, k) => (
            <label key={k} className="flex cursor-pointer items-center gap-2 py-1 opacity-70">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={false} aria-label={`Consumi ${p.foods!.name}`} onChange={() => persist([...items, ...toItems([p]).map((it) => ({ ...it, planned_grams: it.grams }))])} />
              <span className="flex-1">{p.foods!.name}</span><span className="text-xs text-muted-foreground">{fmt(Number(p.grams))}g</span>
            </label>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2"><Check className="h-4 w-4 text-primary" />Registrada (personalizada) · {fmt(Number(log.kcal))} kcal</span>
        <div className="flex flex-wrap gap-1"><CustomLog patientId={patientId} media={false} includePlanned={false} label="Adicionar alimento" onSave={(more) => persist([...items, ...more])} /><Button size="sm" variant="ghost" onClick={onUndo}><Undo2 className="mr-1 h-4 w-4" />Desfazer</Button></div>
      </div>
    </div>
  );
}

// Resizes the photo in memory (max 800px JPEG); nothing is uploaded or stored.
async function compressImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Formato de foto não suportado"));
      el.src = url;
    });
    const w = img.naturalWidth, h = img.naturalHeight;
    const scale = Math.min(1, 800 / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.75);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function CustomLog({ patientId, onSave, planned = [], label = "Registro personalizado", triggerClassName, includePlanned = true, media = true, mediaTrigger = false, single = false }: {
  patientId: string;
  onSave: (items: LogItem[]) => Promise<void>;
  planned?: PlanItem[];
  label?: string;
  triggerClassName?: string;
  includePlanned?: boolean;
  media?: boolean;
  mediaTrigger?: boolean;
  single?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const viewportStyle = useKeyboardViewport(open);
  const [pc, setPc] = useState<{ eaten: boolean; grams: string }[]>([]);
  const resetPlanned = () => setPc(planned.map((i) => ({ eaten: false, grams: String(Number(i.grams)) })));
  const [q, setQ] = useState("");
  const [items, setItems] = useState<{ food: Food; grams: string; recipe?: RecipeInfo }[]>([]);
  const [pending, setPending] = useState<(Food & { brand?: string | null; servingGrams?: number | null; servingLabel?: string | null }) | null>(null);
  const [pendingGrams, setPendingGrams] = useState("100");
  const [pendingRecipe, setPendingRecipe] = useState<RecipeOption | null>(null);
  const [recipeFactor, setRecipeFactor] = useState("1");
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const analyze = useServerFn(analyzeMealPhoto);
  const [analyzing, setAnalyzing] = useState(false);
  const analyzeAudio = useServerFn(analyzeMealAudio);
  const [recording, setRecording] = useState(false);
  const recRef = useRef<MediaRecorder | null>(null);
  const applyFound = (res: { items: { name: string; grams: number; food: Food | null }[]; error?: string }, source: string) => {
    if (res.error) { toast.error(res.error); return; }
    const found = res.items.filter((i) => i.food);
    const missing = res.items.filter((i) => !i.food).map((i) => i.name);
    if (!res.items.length) { toast.info(`Nenhum alimento identificado ${source}.`); return; }
    setItems((s) => [...s, ...found.map((i) => ({ food: i.food!, grams: String(i.grams) }))]);
    if (found.length) toast.success(`${found.length} alimento(s) identificado(s). Confira os gramas antes de registrar.`);
    if (missing.length) toast.info(`Não encontrei no dicionário: ${missing.join(", ")}. Busque manualmente.`);
  };
  const toggleRecording = async () => {
    if (recording) { recRef.current?.stop(); return; }
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) { toast.error("Seu navegador não permite gravar áudio. Abra o app no Safari ou Chrome."); return; }
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { toast.error("Permita o acesso ao microfone para falar a refeição."); return; }
    const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported?.(m));
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
    const chunks: Blob[] = [];
    const timer = setTimeout(() => { if (rec.state === "recording") rec.stop(); }, 60_000);
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      clearTimeout(timer);
      stream.getTracks().forEach((t) => t.stop());
      setRecording(false);
      const blob = new Blob(chunks, { type: (rec.mimeType || mime || "audio/webm").split(";")[0] ?? "audio/webm" });
      if (blob.size < 1000) { toast.info("Gravação muito curta. Toque, fale a refeição e toque de novo para concluir."); return; }
      setAnalyzing(true);
      try {
        const audio = await new Promise<string>((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = fail; r.readAsDataURL(blob); });
        applyFound(await analyzeAudio({ data: { audio } }), "na fala");
      } catch (e) {
        console.error("audio analysis", e);
        const msg = e instanceof Error ? e.message : "";
        toast.error(/unauthorized/i.test(msg) ? "Sua sessão expirou. Entre novamente." : "Não foi possível analisar o áudio.");
      } finally { setAnalyzing(false); }
    };
    recRef.current = rec;
    rec.start();
    setRecording(true);
  };
  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    setAnalyzing(true);
    try {
      const image = await compressImage(file);
      const res = await analyze({ data: { image } });
      if (res.error) { toast.error(res.error); return; }
      const found = res.items.filter((i) => i.food);
      const missing = res.items.filter((i) => !i.food).map((i) => i.name);
      if (!res.items.length) { toast.info("Nenhum alimento identificado na foto."); return; }
      setItems((s) => [...s, ...found.map((i) => ({ food: i.food!, grams: String(i.grams) }))]);
      if (found.length) toast.success(`${found.length} alimento(s) identificado(s). Confira os gramas antes de registrar.`);
      if (missing.length) toast.info(`Não encontrei no dicionário: ${missing.join(", ")}. Busque manualmente.`);
    } catch (e) {
      console.error("photo analysis", e);
      const msg = e instanceof Error ? e.message : "";
      toast.error(/unauthorized/i.test(msg) ? "Sua sessão expirou. Entre novamente." : msg.includes("Formato") ? msg : "Não foi possível analisar a foto.");
    } finally { setAnalyzing(false); }
  };
  const { data: frequent = [] } = useQuery({
    enabled: open,
    queryKey: ["frequent-foods", patientId],
    queryFn: async (): Promise<Food[]> => {
      const { data, error } = await db.from("daily_meal_logs").select("items").eq("patient_id", patientId).order("log_date", { ascending: false }).limit(60);
      if (error) throw error;
      const count = new Map<string, number>();
      for (const row of data ?? []) {
        for (const it of (row.items ?? []) as LogItem[]) {
          if (it.food_id && UUID_RE.test(it.food_id)) count.set(it.food_id, (count.get(it.food_id) ?? 0) + 1);
        }
      }
      const ids = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id]) => id);
      if (!ids.length) return [];
      const { data: foods, error: ferr } = await supabase.from("foods").select("id,name,kcal,carbs,protein,fat,fiber").in("id", ids);
      if (ferr) throw ferr;
      return ids.map((id) => (foods ?? []).find((f) => f.id === id)).filter((f): f is Food => !!f);
    },
  });
  const addPending = async () => {
    if (!pending) return;
    const grams = Number(pendingGrams.replace(",", "."));
    if (!(grams > 0)) { toast.error("Informe a quantidade em gramas"); return; }
    if (single) {
      await onSave([{ food_id: pending.id, name: pending.name, grams, ...macrosFor(pending, grams) }]);
      setOpen(false);
      setPending(null);
      setQ("");
      return;
    }
    setItems((s) => [...s, { food: pending, grams: pendingGrams }]);
    setPending(null);
  };
  const { data: foods = [] } = useQuery({
    enabled: open && q.trim().length >= 2,
    queryKey: ["food-search", q],
    queryFn: async (): Promise<Food[]> => {
      const { data, error } = await supabase.from("foods").select("id,name,kcal,carbs,protein,fat,fiber").ilike("name", `%${q.trim()}%`).order("name").limit(20);
      if (error) throw error;
      return data as Food[];
    },
  });
  const addRecipe = async () => {
    if (!pendingRecipe) return;
    const factor = Number(recipeFactor.replace(",", "."));
    if (!(factor > 0)) { toast.error("Informe uma quantidade válida de porções"); return; }
    const logged = recipeToLogItems(pendingRecipe, factor);
    if (single) {
      await onSave(logged);
      setOpen(false);
    } else {
      setItems((current) => [...current, ...logged.map((item) => ({ food: foodFromLogItem(item), grams: String(item.grams), recipe: { id: pendingRecipe.id, name: pendingRecipe.name, preparation: pendingRecipe.preparation } }))]);
    }
    setPendingRecipe(null);
    setQ("");
  };
  const { data: recipes = [] } = useQuery({
    enabled: open,
    queryKey: ["diary-recipes", patientId],
    queryFn: async (): Promise<RecipeOption[]> => {
      const { data, error } = await db.from("snack_options").select("id,name,preparation,snack_option_items(food_id,grams,position,foods(id,name,kcal,carbs,protein,fat,fiber))").order("name");
      if (error) throw error;
      return (data ?? []).map((recipe: { id: string; name: string; preparation: string | null; snack_option_items: { food_id: string; grams: number; position: number; foods: Food | null }[] }) => ({
        id: recipe.id, name: recipe.name, preparation: recipe.preparation,
        items: [...recipe.snack_option_items].sort((a, b) => a.position - b.position).map((item) => ({ foods: item.foods, grams: item.grams })),
      })).filter((recipe: RecipeOption) => recipe.items.some((item) => item.foods));
    },
  });
  const matchingRecipes = q.trim().length >= 2 ? recipes.filter((recipe) => recipe.name.toLowerCase().includes(q.trim().toLowerCase()) || recipe.items.some((item) => item.foods?.name.toLowerCase().includes(q.trim().toLowerCase()))).slice(0, 8) : [];
  const [debouncedQ, setDebouncedQ] = useState("");
  useEffect(() => { const t = setTimeout(() => setDebouncedQ(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const { data: branded } = useQuery({
    enabled: open && debouncedQ.length >= 3,
    queryKey: ["off-search", debouncedQ],
    staleTime: 5 * 60_000,
    placeholderData: (prev) => prev,
    queryFn: () => searchBrandedFoods({ data: { q: debouncedQ } }),
  });
  const plannedPicked = adjustedLogItems(planned.filter((i) => i.foods).map((i, k) => ({ food: i.foods!, plannedGrams: Number(i.grams), grams: Number(pc[k]?.grams.replace(",", ".")) || 0, eaten: pc[k]?.eaten ?? false }))).filter((a) => !a.omitted);
  const extra = items.flatMap(({ food, grams, recipe }) => {
    const item: LogItem = { food_id: food.id, name: food.name, grams: Number(grams.replace(",", ".")) || 0, ...macrosFor(food, Number(grams.replace(",", ".")) || 0) };
    return recipe ? withRecipe([item], recipe) : [item];
  });
  const list = [...plannedPicked, ...extra];
  const total = sumMacros(list);
  const planFoods = planned.filter((i) => i.foods);
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { resetPlanned(); setItems([]); } else { if (recRef.current?.state === "recording") recRef.current.stop(); setItems([]); setQ(""); setPending(null); setPendingRecipe(null); } }}>
      {!mediaTrigger && <DialogTrigger asChild>{triggerClassName ? <button type="button" className={triggerClassName}>{!single && <Plus className="h-4 w-4" />}{label}</button> : <Button size="sm" variant="secondary"><Plus className="mr-1 h-4 w-4" />{label}</Button>}</DialogTrigger>}
      {mediaTrigger && <div className="flex gap-2">
        <button type="button" data-tour="meal-voice" aria-label="Falar refeição" title="Falar refeição" onClick={() => { setOpen(true); void toggleRecording(); }} className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#1D473B] text-white dark:bg-[#F25830] dark:text-black"><Mic className="h-5 w-5" /></button>
        <label data-tour="meal-photo" aria-label="Registrar refeição por foto" title="Registrar refeição por foto" onClick={() => setOpen(true)} className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl bg-[#1D473B] text-white dark:bg-[#F25830] dark:text-black">
          <Camera className="h-5 w-5" /><input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      </div>}
      <DialogContent style={viewportStyle} className="max-h-[90dvh] overflow-y-auto overscroll-contain" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader className="flex-row items-center justify-between gap-2 space-y-0 pr-8">
          <DialogTitle>{single ? "Substituir alimento" : "Registro personalizado"}</DialogTitle>
          {media && !mediaTrigger && <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => void toggleRecording()} disabled={analyzing || !!pending}
            aria-label={recording ? "Concluir gravação" : "Falar refeição"} title={recording ? "Concluir gravação" : "Falar refeição"}
            className={"flex h-10 w-10 items-center justify-center rounded-full shadow disabled:opacity-60 " + (recording ? "animate-pulse bg-accent text-accent-foreground" : "bg-primary text-primary-foreground hover:bg-primary/90")}>
            {recording ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}
          </button>
          <label aria-label="Registrar por foto" title="Registrar por foto" className={"flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground shadow hover:bg-primary/90" + (analyzing || pending ? " pointer-events-none opacity-60" : "")}>
            {analyzing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
            <input type="file" accept="image/*" capture="environment" className="hidden" disabled={analyzing || !!pending}
              onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          </div>}
        </DialogHeader>
        {recording && <div className="flex items-center justify-between gap-3 text-xs font-medium text-accent"><p>Gravando... fale os alimentos e quantidades (ex.: "150 gramas de arroz e um filé de frango") e toque no quadrado para concluir.</p><Button type="button" size="icon" variant="secondary" aria-label="Concluir gravação" onClick={() => recRef.current?.stop()}><Square className="h-4 w-4" /></Button></div>}
        {analyzing && <p className="text-xs text-muted-foreground">Analisando...</p>}
        {includePlanned && planFoods.length > 0 && (
          <details className="rounded-lg border px-3 py-2">
            <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-accent">Incluir itens da refeição original</summary>
            {planFoods.map((i, k) => {
              const c = pc[k] ?? { eaten: false, grams: String(Number(i.grams)) };
              const setC = (patch: Partial<typeof c>) => setPc((s) => planFoods.map((_, j) => (j === k ? { ...c, ...patch } : s[j] ?? { eaten: false, grams: String(Number(planFoods[j]!.grams)) })));
              const g = Number(c.grams.replace(",", ".")) || 0;
              return (
                <div key={k} className="border-b py-2 last:border-b-0">
                  <div className={"flex items-center gap-2 text-sm" + (c.eaten ? "" : " opacity-60")}>
                    <input type="checkbox" className="h-4 w-4 shrink-0 accent-primary" checked={c.eaten} onChange={(e) => setC({ eaten: e.target.checked })} aria-label={`Consumi ${i.foods!.name}`} />
                    <span className="min-w-0 flex-1">{i.foods!.name}</span>
                    <Input className="h-8 w-16 shrink-0 text-right" inputMode="decimal" disabled={!c.eaten} value={c.grams} onChange={(e) => setC({ grams: e.target.value })} aria-label={`Gramas de ${i.foods!.name}`} />
                    <span className="text-xs text-muted-foreground">g</span>
                  </div>
                  {(i.notes || (c.eaten && g !== Number(i.grams))) && (
                    <p className="ml-6 mt-1 text-xs text-muted-foreground">
                      {i.notes && <span className="italic">Obs.: {i.notes} </span>}
                      {c.eaten && g !== Number(i.grams) && <span className="text-accent">Planejado: {fmt(Number(i.grams))}g</span>}
                    </p>
                  )}
                </div>
              );
            })}
          </details>
        )}
        {pendingRecipe ? (
          <div className="space-y-3 rounded-xl border bg-secondary/40 p-4">
            <div><p className="font-display text-lg font-semibold">{pendingRecipe.name}</p><p className="text-xs text-accent">Receita</p></div>
            <ul className="divide-y text-sm">{recipeToLogItems(pendingRecipe, Number(recipeFactor.replace(",", ".")) || 0).map((item, index) => <li key={`${item.food_id}-${index}`} className="flex justify-between gap-3 py-1.5"><span>{item.name}</span><span>{fmt(item.grams)} g</span></li>)}</ul>
            <div className="flex items-center gap-2"><Input className="w-24" inputMode="decimal" value={recipeFactor} onChange={(e) => setRecipeFactor(e.target.value)} aria-label="Quantidade de porções" /><span className="text-sm">porção(ões)</span></div>
            {parseSteps(pendingRecipe.preparation).length > 0 && <details className="text-sm"><summary className="cursor-pointer font-medium text-primary">Modo de preparo</summary><ol className="mt-2 list-decimal space-y-1 pl-5">{parseSteps(pendingRecipe.preparation).map((step, index) => <li key={index}>{step}</li>)}</ol></details>}
            <div className="flex gap-2"><Button size="sm" onClick={() => void addRecipe()}><Plus className="h-4 w-4" />Adicionar receita</Button><Button size="sm" variant="ghost" onClick={() => setPendingRecipe(null)}>Cancelar</Button></div>
          </div>
        ) : pending ? (
          <div className="space-y-3 rounded-xl border bg-secondary/40 p-4">
            <div className="text-center">
              <p className="font-display text-lg font-semibold leading-tight">{pending.name}</p>
              {pending.brand && <p className="text-sm font-medium text-muted-foreground">{pending.brand}</p>}
              {UUID_RE.test(pending.id) && (
                <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary"><BadgeCheck className="h-4 w-4" />Informação nutricional verificada · Tabela oficial</p>
              )}
            </div>
            {(() => {
              const g = Number(pendingGrams.replace(",", ".")) || 0;
              const m = macrosFor(pending, g);
              return (
                <div className="grid grid-cols-4 gap-1 text-center">
                  {[[`${fmt(m.kcal)}`, "kcal"], [`${fmt(m.carbs)} g`, "Carboidratos"], [`${fmt(m.protein)} g`, "Proteína"], [`${fmt(m.fat)} g`, "Gordura"]].map(([v, l]) => (
                    <div key={l}><p className="text-base font-bold sm:text-lg">{v}</p><p className="text-[11px] text-muted-foreground">{l}</p></div>
                  ))}
                </div>
              );
            })()}
            {foodTags(pending).length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5">
                {foodTags(pending).map((t) => (
                  <span key={t.label} className={`rounded-full px-2 py-0.5 text-xs font-medium ${t.tone === "good" ? "bg-primary/15 text-primary" : "bg-accent/15 text-accent"}`}>{t.label}</span>
                ))}
              </div>
            )}
            <div className="flex flex-wrap justify-center gap-1.5">
              {pending.servingGrams && <Button size="sm" variant="outline" type="button" onClick={() => setPendingGrams(String(pending.servingGrams))}>1 porção ({pending.servingGrams} g)</Button>}
              {!pending.brand && householdMeasures(pending.name).map((m) => (
                <Button key={m.label} size="sm" variant="outline" type="button" onClick={() => setPendingGrams(String(m.grams).replace(".", ","))}>{m.label} ({String(m.grams).replace(".", ",")} g)</Button>
              ))}
              <Button size="sm" variant="outline" type="button" onClick={() => setPendingGrams("100")}>100 g</Button>
            </div>
            <div className="flex items-center justify-center gap-2">
              <Input className="w-24" inputMode="decimal" value={pendingGrams} onChange={(e) => setPendingGrams(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addPending(); } }} />
              <span className="text-sm">g</span>
              <Button size="sm" onClick={() => void addPending()}><Plus className="mr-1 h-4 w-4" />{single ? "Confirmar substituição" : "Adicionar"}</Button>
              <Button size="sm" variant="ghost" onClick={() => setPending(null)}>Cancelar</Button>
            </div>
          </div>
        ) : (
          <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-9 text-base md:text-base" placeholder={items.length ? "Buscar outro alimento" : "Buscar alimento"} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        )}
        {!pending && !pendingRecipe && q.trim().length < 2 && frequent.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-accent">Mais usados</p>
            <ul className="max-h-80 divide-y overflow-y-auto rounded-md border">
              {frequent.map((f) => (
                <li key={f.id} className="flex items-center gap-2 px-3 py-1.5 hover:bg-secondary">
                  <button type="button" className="min-w-0 flex-1 py-1 text-left text-sm"
                    onClick={() => { setPending(f); setPendingGrams("100"); }}>{f.name} <span className="text-xs text-muted-foreground">{fmt(f.kcal)} kcal/100g</span></button>
                  <Button type="button" size="icon" variant="outline" className="h-8 w-8 shrink-0 rounded-full border-2 border-primary text-primary" aria-label={`Adicionar ${f.name}`}
                    onClick={() => { setPending(f); setPendingGrams("100"); }}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {!pending && !pendingRecipe && q.trim().length >= 2 && (
          <ul className="max-h-80 divide-y overflow-y-auto rounded-md border">
            {matchingRecipes.map((recipe) => (
              <li key={`recipe-${recipe.id}`}><button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-secondary" onClick={() => { setPendingRecipe(recipe); setRecipeFactor("1"); }}>
                <span className="block font-medium">{recipe.name}</span><span className="text-xs text-accent">Receita · {recipe.items.length} ingrediente(s)</span>
              </button></li>
            ))}
            {foods.map((f) => (
              <li key={f.id}><button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-secondary"
                onClick={() => { setPending(f); setPendingGrams("100"); setQ(""); }}>{f.name} <span className="text-xs text-muted-foreground">{fmt(f.kcal)} kcal/100g</span></button></li>
            ))}
            {(branded?.items ?? []).map((b) => {
              const food = { id: b.id, name: brandedLabel(b), brand: b.brand, servingGrams: b.servingGrams, servingLabel: b.servingLabel, kcal: b.kcal, carbs: b.carbs, protein: b.protein, fat: b.fat, fiber: b.fiber };
              const g = b.servingGrams ?? 100;
              return (
                <li key={b.id} className="flex items-center gap-2 px-3 py-2.5 hover:bg-secondary">
                  <button type="button" className="min-w-0 flex-1 text-left"
                    onClick={() => { setPending(food); setPendingGrams(String(g)); setQ(""); }}>
                    <p className="font-semibold leading-tight">{b.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{[b.brand, b.servingLabel ?? `${g} g`].filter(Boolean).join(", ")}</p>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{b.brand ? "Marca" : "Alimento"}</span>
                      <span className="text-sm font-medium">{fmt((b.kcal * g) / 100)} kcal</span>
                    </div>
                  </button>
                  <Button type="button" size="icon" variant="outline" className="shrink-0 rounded-full border-2 border-primary text-primary" aria-label={`Adicionar ${b.name}`}
                    onClick={() => { setPending(food); setPendingGrams(String(g)); }}>
                    <Plus className="h-5 w-5" />
                  </Button>
                </li>
              );
            })}
            {foods.length === 0 && matchingRecipes.length === 0 && !(branded?.items.length) && <li className="px-3 py-2 text-sm text-muted-foreground">Nenhum alimento ou receita encontrado.</li>}
          </ul>
        )}
        {items.length > 0 && <p className="text-xs font-semibold uppercase tracking-wide text-accent">Alimentos adicionados ({items.length})</p>}
        <ul className="space-y-2">
          {items.map((it, i) => (
            <li key={i} className="flex items-center gap-2 rounded-lg px-1 text-sm transition-colors"
              onTouchStart={(e) => { const touch = e.changedTouches[0]; if (touch) touchStart.current = { x: touch.clientX, y: touch.clientY }; }}
              onTouchEnd={(e) => { const touch = e.changedTouches[0]; const start = touchStart.current; touchStart.current = null; if (touch && start && start.x - touch.clientX > 70 && Math.abs(start.x - touch.clientX) > Math.abs(start.y - touch.clientY)) setItems((s) => s.filter((_, j) => j !== i)); }}>
              <span className="flex-1"><span className="block">{it.food.name}</span><span className="text-xs text-muted-foreground">{it.recipe ? `Receita · ${it.recipe.name}` : "Item"} · {fmt(extra[i]!.kcal)} kcal</span></span>
              <Input className="w-20" inputMode="decimal" value={it.grams} onChange={(e) => setItems((s) => s.map((x, j) => j === i ? { ...x, grams: e.target.value } : x))} />
              <span>g</span>
              <Button size="icon" variant="ghost" aria-label="Remover" onClick={() => setItems((s) => s.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
        <p className="text-sm font-medium">Total: {fmt(total.kcal)} kcal · C {fmt(total.carbs)}g · P {fmt(total.protein)}g · G {fmt(total.fat)}g</p>
        <div className="flex flex-wrap items-center gap-2">
          {!single && <Button disabled={!list.length || !!pending || !!pendingRecipe} onClick={async () => { await onSave(list); setOpen(false); setItems([]); }}>Registrar refeição ({list.length} {list.length === 1 ? "alimento" : "alimentos"})</Button>}
          {!single && <RecipeContribution patientId={patientId} items={list} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ExtraMealLogs({ patientId, date, logs }: { patientId: string; date: string; logs: MealLog[] }) {
  const refresh = useRefresh(patientId, date);
  const extras = logs.filter((log) => !log.meal_id && !isOtherDrinkLog(log));
  const [drafting, setDrafting] = useState(false);
  const add = async (items: LogItem[]) => {
    const total = sumMacros(items);
    const { error } = await db.from("daily_meal_logs").insert({ patient_id: patientId, log_date: date, meal_id: null, meal_name: `Refeição extra ${extras.length + 1}`, source: "custom", items, ...total });
    if (error) { toast.error(error.message); return; }
    toast.success("Refeição adicionada");
    refresh();
  };
  const remove = async (id: string) => {
    const { error } = await db.from("daily_meal_logs").delete().eq("id", id);
    if (error) toast.error(error.message); else refresh();
  };
  const rename = async (id: string, name: string) => {
    if (!name.trim()) return;
    const { error } = await db.from("daily_meal_logs").update({ meal_name: name.trim() }).eq("id", id);
    if (error) toast.error(error.message); else refresh();
  };
  return (
    <div className="space-y-3">
      {extras.map((log) => (
        <section key={log.id} className="rounded-2xl border border-[#4e5e59] bg-[#fdfbf8] p-4 dark:border-[#51322c] dark:bg-[#2b2b2b]">
          <div className="mb-2 flex items-center gap-2">
            <Input className="h-9 flex-1 border-0 bg-transparent font-display text-lg font-medium shadow-none" defaultValue={log.meal_name} aria-label="Nome da refeição extra" onBlur={(e) => { if (e.target.value !== log.meal_name) void rename(log.id, e.target.value); }} />
            <span className="font-display text-sm text-[#F25830] dark:text-[#337d68]">{fmt(Number(log.kcal))} kcal</span>
          </div>
          <CustomLogEditor patientId={patientId} date={date} log={log} onUndo={() => void remove(log.id)} />
        </section>
      ))}
      {drafting ? (
        <section className="rounded-2xl border border-[#4e5e59] bg-[#fdfbf8] p-5 dark:border-[#51322c] dark:bg-[#2b2b2b]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="font-display text-lg font-medium">{`Refeição extra ${extras.length + 1}`}</span>
            <button type="button" aria-label="Cancelar" onClick={() => setDrafting(false)} className="text-[#1D473B] dark:text-[#F25830]"><X className="h-5 w-5" /></button>
          </div>
          <MealCheckIn patientId={patientId} date={date} meal={{ id: "extra-draft", name: `Refeição extra ${extras.length + 1}`, meal_items: [], options: [] }} allowSubstitute={false} onRegister={async (items) => { await add(items); setDrafting(false); }} />
        </section>
      ) : (
        <button type="button" onClick={() => setDrafting(true)} className="inline-flex items-center gap-2 rounded-xl border border-[#4e5e59] bg-[#fdfbf8] px-3 py-2 font-display text-sm text-[#1D473B] dark:border-[#51322c] dark:bg-[#2b2b2b] dark:text-[#F25830]"><Plus className="h-4 w-4" />Adicionar refeição</button>
      )}
    </div>
  );
}

function prevISODate(date: string) {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  const value = new Date(year, month - 1, day);
  value.setDate(value.getDate() - 1);
  return toISODate(value);
}

const fieldPill =
  "h-11 w-full rounded-lg border-0 bg-[#F5F1E8] px-3 font-sans text-sm text-[#191919] outline-none placeholder:text-[#191919]/60 dark:bg-[#191919] dark:text-[#F5F1E8] dark:placeholder:text-[#F5F1E8]/60";

/** Registro manual de treino (Apenas Dieta), no mesmo visual da caixa de Água. */
function ManualWorkoutCard({
  patientId,
  date,
  weightKg,
}: {
  patientId: string;
  date: string;
  weightKg: number | null;
}) {
  const refresh = useRefresh(patientId, date);
  const [activity, setActivity] = useState("");
  const [minutes, setMinutes] = useState("");
  const [distanceM, setDistanceM] = useState("");
  const swimming = /nata[cç][aã]o|swim/i.test(activity);
  const pacePlaceholder = swimming ? "0:00/100 m" : "0:00/km";
  const pace = useMemo(() => {
    const min = Number(minutes.replace(",", "."));
    const meters = Number(distanceM.replace(",", "."));
    if (!activity || !(min > 0) || !(meters > 0)) return "";
    return cardioPace(min, meters / 1000, activity) ?? "";
  }, [activity, minutes, distanceM]);

  const clearDraft = () => {
    setActivity("");
    setMinutes("");
    setDistanceM("");
  };

  const save = async () => {
    const min = Number(minutes.replace(",", "."));
    const metersRaw = distanceM.trim();
    const meters = metersRaw ? Number(metersRaw.replace(",", ".")) : null;
    if (!activity) {
      toast.error("Escolha o exercício");
      return;
    }
    if (!(min > 0)) {
      toast.error("Informe o tempo em minutos");
      return;
    }
    if (meters != null && (!(meters >= 0) || !Number.isFinite(meters))) {
      toast.error("Informe uma distância válida");
      return;
    }
    if (!weightKg) {
      toast.error("Registre seu peso para calcular o gasto");
      return;
    }
    const met = ACTIVITIES_MET.find((a) => a.name === activity)!.met;
    const isStrength = activity === "Musculação";
    const distanceKm = meters != null && meters > 0 ? meters / 1000 : null;
    const paceValue = distanceKm ? cardioPace(min, distanceKm, activity) : null;
    const { error } = await db.from("workout_logs").insert({
      patient_id: patientId,
      log_date: date,
      activity,
      met,
      minutes: min,
      weight_kg: weightKg,
      kcal: Math.round(workoutKcal(met, weightKg, billableMinutes(activity, min))),
      source: "manual",
      details: {
        kind: isStrength ? "strength" : "cardio",
        distance_km: isStrength ? null : distanceKm,
        pace: isStrength ? null : paceValue,
        note: null,
        ...(isStrength ? { exercises: [] } : { title: `Cardio (${activity})` }),
      },
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Treino salvo");
    clearDraft();
    refresh();
  };

  return (
    <section className="rounded-3xl bg-[#1D473B] p-6 dark:bg-[#F25830]" data-tour="treino-manual">
      <h2 className="font-display text-2xl font-medium leading-none text-[#F5F1E8] dark:text-[#191919]">
        Treino
      </h2>
      <div className="mt-5">
        <Select value={activity || undefined} onValueChange={setActivity}>
          <SelectTrigger
            aria-label="Exercício"
            className={cn(
              fieldPill,
              "justify-between border-0 shadow-none focus:ring-0 data-[placeholder]:text-[#191919]/60 dark:data-[placeholder]:text-[#F5F1E8]/60 [&>svg]:opacity-60",
            )}
          >
            <SelectValue placeholder="Exercício" />
          </SelectTrigger>
          <SelectContent>
            {ACTIVITIES_MET.map((item) => (
              <SelectItem key={item.name} value={item.name}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2.5">
        <label className="min-w-0">
          <span className="mb-1.5 block font-display text-sm font-normal text-[#F25830] dark:text-[#1D473B]">
            Tempo
          </span>
          <input
            aria-label="Tempo em minutos"
            inputMode="decimal"
            placeholder="0 min"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value.replace(/[^0-9.,]/g, ""))}
            className={fieldPill}
          />
        </label>
        <label className="min-w-0">
          <span className="mb-1.5 block font-display text-sm font-normal text-[#F25830] dark:text-[#1D473B]">
            Distância
          </span>
          <input
            aria-label="Distância em metros"
            inputMode="decimal"
            placeholder="0 m"
            value={distanceM}
            onChange={(e) => setDistanceM(e.target.value.replace(/[^0-9.,]/g, ""))}
            className={fieldPill}
          />
        </label>
        <label className="min-w-0">
          <span className="mb-1.5 block font-display text-sm font-normal text-[#F25830] dark:text-[#1D473B]">
            Ritmo
          </span>
          <input
            aria-label="Ritmo calculado"
            readOnly
            tabIndex={-1}
            placeholder={pacePlaceholder}
            value={pace}
            className={cn(fieldPill, "opacity-90")}
          />
        </label>
      </div>
      <div className="mt-5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => void save()}
          className="h-10 rounded-lg bg-[#F25830] px-5 font-display text-sm font-normal text-[#F5F1E8] dark:bg-[#1D473B] dark:text-[#F5F1E8]"
        >
          Salvar
        </button>
        <button
          type="button"
          aria-label="Desfazer rascunho"
          onClick={clearDraft}
          className="text-[#F25830] dark:text-[#1D473B]"
        >
          <Undo2 className="h-6 w-6" />
        </button>
      </div>
    </section>
  );
}

export function WorkoutSection({
  patientId,
  date,
  weightKg,
  workouts,
  manual = true,
  trainingOpenRequest = 0,
  pagination,
  serviceType,
}: {
  patientId: string;
  date: string;
  weightKg: number | null;
  workouts: Workout[];
  manual?: boolean;
  email?: string | null;
  trainingOpenRequest?: number;
  pagination?: ReactNode;
  serviceType?: string | null;
}) {
  const { workoutActive } = useTrainingEmbedChrome();
  const refresh = useRefresh(patientId, date);
  const trainingOrigin = useMemo(() => originFromPartnerUrl(TRAINING_DIARY_URL), []);
  const prevWorkoutActive = useRef(workoutActive);
  useEffect(() => {
    if (manual) return;
    const onMessage = (event: MessageEvent) => {
      const parsed = parseTrainingEmbedChromeMessage(event.data, event.origin, trainingOrigin);
      if (parsed?.kind === "workoutLogged") refresh();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [manual, refresh, trainingOrigin]);
  useEffect(() => {
    if (manual) return;
    if (prevWorkoutActive.current && !workoutActive) {
      refresh();
      const retrySlow = window.setTimeout(refresh, 3000);
      const retryLater = window.setTimeout(refresh, 9000);
      prevWorkoutActive.current = workoutActive;
      return () => {
        window.clearTimeout(retrySlow);
        window.clearTimeout(retryLater);
      };
    }
    prevWorkoutActive.current = workoutActive;
  }, [workoutActive, manual, refresh]);
  const yesterday = prevISODate(date);
  const onDateChange = (_next: Date) => {
    refresh();
  };
  const weekSummary = workoutActive || manual ? null : <WeeklyTreinosCard patientId={patientId} date={date} serviceType={serviceType} />;

  if (manual) {
    return (
      <section className="space-y-4">
        {weekSummary}
        <ManualWorkoutCard patientId={patientId} date={date} weightKg={weightKg} />
        {pagination}
        <div className="space-y-4">
          <WorkoutDayCard
            title="Hoje"
            patientId={patientId}
            date={date}
            readOnly={false}
            onDateChange={onDateChange}
            hideWhenEmpty
          />
          <WorkoutDayCard
            title="Ontem"
            patientId={patientId}
            date={yesterday}
            readOnly={false}
            onDateChange={onDateChange}
          />
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      {weekSummary}
      <div className="flex min-h-[min(72dvh,calc(100dvh-15rem))] min-w-0 flex-col overflow-x-hidden bg-background">
        <TrainingSheetEmbed
          placement="inline"
          openRequest={trainingOpenRequest}
          selectedDate={date}
          className="min-h-full w-full"
        />
      </div>
      {workouts.length > 0 ? (
        <ul className="space-y-2 text-sm">
          {workouts.map((w) => (
            <li key={w.id} className="flex items-center justify-between">
              <span>
                {w.activity} · {fmt(Number(w.minutes))} min
                {w.source !== "manual" && <span className="text-xs text-muted-foreground"> (app de treino)</span>}
              </span>
              <span className="font-semibold">{fmt(Number(w.kcal))} kcal</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nenhum treino hoje. Seus treinos aparecem aqui automaticamente ao finalizar no app de treino.
        </p>
      )}
      {pagination}
    </section>
  );
}

async function upsertJournal(patientId: string, date: string, patch: Record<string, unknown>) {
  const { error } = await db.from("daily_journal").upsert({ patient_id: patientId, log_date: date, ...patch }, { onConflict: "patient_id,log_date" });
  if (error) throw error;
}

type DrinkFood = { id: string; name: string; kcal: number; carbs: number; protein: number; fat: number; fiber: number };

function drinkFieldBox(className?: string) {
  return cn(
    "h-10 rounded-lg border border-[#4e5e59] bg-[#fdfbf8] font-sans text-sm dark:border-[#51322c] dark:bg-[#191919]",
    className,
  );
}

/** Título Outras bebidas = text-xl (20px); nome da bebida 8px menor; totais 2px menores que o nome. */
const otherDrinkRowNameClass = "font-display text-xs font-normal text-[#191919] dark:text-[#F5F1E8]";
const otherDrinkRowStatsClass = "font-display text-[10px] font-normal leading-none";
const otherDrinkRowQtyClass = "text-[#1D473B] dark:text-[#337d68]";
const otherDrinkRowKcalClass = "text-[#F25830] dark:text-[#337d68]";
const otherDrinkListClass =
  "mt-4 list-none p-0 [&>li]:py-3 [&>li:first-child]:pt-0 [&>li+li]:before:mb-3 [&>li+li]:before:block [&>li+li]:before:h-px [&>li+li]:before:w-full [&>li+li]:before:rounded-full [&>li+li]:before:bg-[#4e5e59] dark:[&>li+li]:before:bg-[#51322c] [&>li+li]:before:content-['']";

function OtherDrinksBeveragePicker({
  options,
  value,
  onChange,
  triggerClassName,
  favoriteIds,
}: {
  options: DrinkFood[];
  value: string;
  onChange: (id: string) => void;
  triggerClassName?: string;
  favoriteIds: ReadonlySet<string>;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((f) => f.id === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label="Escolher bebida"
          className={cn(
            drinkFieldBox(),
            "flex min-w-[11.5rem] flex-[2] basis-[11.5rem] items-center justify-between gap-2 px-3 text-left font-sans text-sm",
            !selected && "text-[#191919]/60 dark:text-[#F5F1E8]/60",
            selected && "text-[#191919] dark:text-[#F5F1E8]",
            triggerClassName,
          )}
        >
          <span className="truncate">{selected?.name ?? "Bebida"}</span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-60" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[min(100vw-2.5rem,var(--radix-popover-trigger-width))] border-[#4e5e59] bg-[#fdfbf8] p-0 dark:border-[#51322c] dark:bg-[#2b2b2b]"
        align="start"
      >
        <Command className="bg-transparent">
          <CommandInput
            placeholder="Buscar bebida"
            className="font-sans text-base text-ink placeholder:text-[#4e5e59]/60 dark:placeholder:text-[#F5F1E8]/60"
          />
          <CommandList>
            <CommandEmpty className="font-sans text-sm text-[#4e5e59] dark:text-[#965d52]">Nenhuma bebida encontrada.</CommandEmpty>
            <CommandGroup>
              {options.map((f) => (
                <CommandItem
                  key={f.id}
                  value={f.name}
                  className="font-sans text-sm text-ink dark:text-[#F5F1E8]"
                  onSelect={() => {
                    onChange(f.id);
                    setOpen(false);
                  }}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    {favoriteIds.has(f.id) ? (
                      <Star className="h-4 w-4 shrink-0 fill-current text-[#1D473B] dark:text-[#F25830]" aria-hidden />
                    ) : (
                      <span className="h-4 w-4 shrink-0" aria-hidden />
                    )}
                    <span className="truncate">{f.name}</span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function OtherDrinksSearchDialog({
  open,
  onOpenChange,
  onPick,
  favoriteIds,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (food: DrinkFood) => void;
  favoriteIds: ReadonlySet<string>;
}) {
  const [q, setQ] = useState("");
  const viewportStyle = useKeyboardViewport(open);
  const { data: foods = [] } = useQuery({
    queryKey: ["foods"],
    queryFn: () => fetchAllFoods() as Promise<DrinkFood[]>,
    enabled: open,
  });
  const term = q.trim().toLowerCase();
  const list = sortFoodsFavoritesFirst(
    foods
      .filter((f) => isBeverageFoodName(f.name) && !isPlainWaterName(f.name))
      .filter((f) => !term || f.name.toLowerCase().includes(term)),
    favoriteIds,
  ).slice(0, 50);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent style={viewportStyle} className="max-h-[90dvh] overflow-y-auto overscroll-contain [&>button:last-child]:hidden">
        <div className="flex items-center justify-between">
          <DialogTitle className="font-display text-xl font-medium">Buscar bebida</DialogTitle>
          <DialogClose aria-label="Fechar" className="text-[#4e5e59] dark:text-[#965d52]">
            <X className="h-7 w-7" />
          </DialogClose>
        </div>
        <label className="flex items-center gap-2 rounded-xl border border-[#4e5e59] bg-[#fdfbf8] px-3 py-2.5 font-sans text-[#4e5e59] dark:border-[#51322c] dark:bg-[#2b2b2b]">
          <Search className="h-5 w-5 shrink-0" />
          <input
            className="min-w-0 w-full bg-transparent font-sans text-base outline-none placeholder:text-[#4e5e59]/60 dark:placeholder:text-[#F5F1E8]/60"
            placeholder="Buscar bebida"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <ul className="max-h-80 overflow-y-auto rounded-xl border border-[#4e5e59] bg-[#fdfbf8] font-sans divide-y divide-[#4e5e59] dark:divide-[#51322c] dark:border-[#51322c] dark:bg-[#2b2b2b]">
          {list.length === 0 && <li className="p-4 text-sm text-[#4e5e59] dark:text-[#965d52]">Nenhuma bebida encontrada.</li>}
          {list.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left font-sans text-sm text-ink dark:text-[#F5F1E8]"
                onClick={() => {
                  onPick(f);
                  onOpenChange(false);
                  setQ("");
                }}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {favoriteIds.has(f.id) ? (
                    <Star className="h-4 w-4 shrink-0 fill-current text-[#1D473B] dark:text-[#F25830]" aria-hidden />
                  ) : (
                    <span className="h-4 w-4 shrink-0" aria-hidden />
                  )}
                  <span className="truncate">{f.name}</span>
                </span>
                <span className="shrink-0 text-[#F25830] dark:text-[#337d68]">{fmt(Number(f.kcal), 0)} kcal/100ml</span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

export function OtherDrinksCard({ patientId, date, logs }: { patientId: string; date: string; logs: MealLog[] }) {
  const refresh = useRefresh(patientId, date);
  const qc = useQueryClient();
  const drinkLogs = logs.filter((log) => isOtherDrinkLog(log));
  const [draftFoodId, setDraftFoodId] = useState("");
  const [draftMl, setDraftMl] = useState("");
  const [editingMlFoodId, setEditingMlFoodId] = useState<string | null>(null);
  const [editingMlValue, setEditingMlValue] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

  const { data: foods = [] } = useQuery({
    queryKey: ["beverage-foods"],
    queryFn: async () => (await fetchAllFoods()) as DrinkFood[],
    staleTime: 10 * 60_000,
  });
  const beverages = useMemo(
    () => foods.filter((f) => isBeverageFoodName(f.name) && !isPlainWaterName(f.name)).sort((a, b) => a.name.localeCompare(b.name)),
    [foods],
  );
  const foodsById = useMemo(() => new Map(foods.map((f) => [f.id, f as DrinkFood])), [foods]);

  const { data: favoriteIds = [] } = useQuery({
    queryKey: ["food-favorites", patientId],
    queryFn: async () => {
      const { data, error } = await db.from("food_favorites").select("food_id").eq("patient_id", patientId);
      if (error) throw error;
      return (data ?? []).map((row: { food_id: string }) => row.food_id);
    },
  });
  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const rows = useMemo(() => {
    const byFood = new Map<
      string,
      { foodId: string; name: string; ml: number; kcal: number; favorite: boolean; logId?: string; createdAt: string }
    >();
    for (const log of drinkLogs) {
      const item = log.items[0];
      const foodId = item?.food_id;
      if (!foodId) continue;
      byFood.set(foodId, {
        foodId,
        name: log.meal_name,
        ml: Number(item.grams) || 0,
        kcal: Number(log.kcal) || 0,
        favorite: favoriteSet.has(foodId),
        logId: log.id,
        createdAt: String(log.created_at ?? ""),
      });
    }
    for (const foodId of favoriteIds) {
      const existing = byFood.get(foodId);
      if (existing) {
        existing.favorite = true;
        continue;
      }
      const food = foodsById.get(foodId);
      if (!food || !isBeverageFoodName(food.name) || isPlainWaterName(food.name)) continue;
      byFood.set(foodId, { foodId, name: food.name, ml: 0, kcal: 0, favorite: true, createdAt: "" });
    }
    return [...byFood.values()].sort((a, b) => {
      if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
      if (a.favorite && b.favorite) return a.name.localeCompare(b.name);
      return a.createdAt.localeCompare(b.createdAt);
    });
  }, [drinkLogs, favoriteIds, favoriteSet, foodsById]);

  const saveDrink = async (
    food: DrinkFood,
    ml: number,
    opts?: { logId?: string; mode?: "add" | "set" },
  ) => {
    const mode = opts?.mode ?? "add";
    if (mode === "set" && ml <= 0) {
      const logId = opts?.logId ?? drinkLogs.find((l) => l.items[0]?.food_id === food.id)?.id;
      if (logId) {
        const { error } = await db.from("daily_meal_logs").delete().eq("id", logId);
        if (error) throw error;
        refresh();
      }
      return;
    }
    if (ml <= 0) {
      toast.error("Informe a quantidade em ml");
      return;
    }
    let totalMl = ml;
    let logId = opts?.logId;
    if (mode === "add") {
      if (logId) {
        const current = drinkLogs.find((l) => l.id === logId);
        const currentMl = Number(current?.items[0]?.grams) || 0;
        totalMl = currentMl + ml;
      } else {
        const existing = drinkLogs.find((l) => l.items[0]?.food_id === food.id);
        if (existing) {
          logId = existing.id;
          totalMl = (Number(existing.items[0]?.grams) || 0) + ml;
        }
      }
    }
    const macros = macrosFor(food, totalMl);
    const item: LogItem = { food_id: food.id, name: food.name, grams: totalMl, item_type: "food", ...macros };
    if (logId) {
      const { error } = await db
        .from("daily_meal_logs")
        .update({ meal_name: food.name, items: [item], ...macros })
        .eq("id", logId);
      if (error) throw error;
    } else {
      const { error } = await db.from("daily_meal_logs").insert({
        patient_id: patientId,
        log_date: date,
        meal_id: null,
        meal_name: food.name,
        source: OTHER_DRINK_LOG_SOURCE,
        items: [item],
        ...macros,
      });
      if (error) throw error;
    }
    refresh();
  };

  const toggleFavorite = async (foodId: string) => {
    if (!foodsById.has(foodId)) {
      toast.error("Esta bebida não está mais no dicionário; não foi possível favoritar.");
      return;
    }
    const on = favoriteSet.has(foodId);
    const { error } = on
      ? await db.from("food_favorites").delete().eq("patient_id", patientId).eq("food_id", foodId)
      : await db.from("food_favorites").upsert(
          { patient_id: patientId, food_id: foodId },
          { onConflict: "patient_id,food_id", ignoreDuplicates: true },
        );
    if (error) {
      toast.error("Não foi possível atualizar favoritos");
      return;
    }
    qc.invalidateQueries({ queryKey: ["food-favorites", patientId] });
  };

  const submitDraft = async (food?: DrinkFood) => {
    const picked = food ?? foodsById.get(draftFoodId);
    if (!picked) {
      toast.error("Selecione uma bebida");
      return;
    }
    const ml = Math.round(Number(draftMl.replace(",", ".")));
    try {
      await saveDrink(picked, ml);
      setDraftMl("");
      setDraftFoodId("");
      toast.success("Bebida registrada");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const commitMlEdit = async (row: (typeof rows)[number]) => {
    const food = foodsById.get(row.foodId);
    if (!food) {
      toast.error("Bebida não encontrada no dicionário");
      setEditingMlFoodId(null);
      return;
    }
    const ml = Math.round(Number(editingMlValue.replace(",", ".")));
    if (ml === Math.round(row.ml)) {
      setEditingMlFoodId(null);
      setEditingMlValue("");
      return;
    }
    try {
      await saveDrink(food, ml, { logId: row.logId, mode: "set" });
      setEditingMlFoodId(null);
      setEditingMlValue("");
      if (ml > 0) toast.success("Quantidade atualizada");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const selectOptions = useMemo(() => sortFoodsFavoritesFirst(beverages, favoriteSet), [beverages, favoriteSet]);

  const renderDrinkRow = (row: (typeof rows)[number]) => {
    const qtyMuted = row.favorite && row.ml <= 0;
    const editing = editingMlFoodId === row.foodId;
    return (
      <li key={row.foodId} className="flex flex-wrap items-center gap-2 gap-y-2">
        <span className={cn(otherDrinkRowNameClass, "min-w-0 shrink-0 max-w-[42%] truncate sm:max-w-[9rem]")}>{row.name}</span>
        <span className={cn(otherDrinkRowStatsClass, "flex min-w-0 items-baseline gap-1")}>
          {editing ? (
            <input
              autoFocus
              aria-label={`Editar ml de ${row.name}`}
              inputMode="numeric"
              value={editingMlValue}
              onChange={(e) => setEditingMlValue(e.target.value.replace(/[^0-9]/g, ""))}
              onKeyDown={(e) => {
                if (e.key === "Enter") void commitMlEdit(row);
                if (e.key === "Escape") {
                  setEditingMlFoodId(null);
                  setEditingMlValue("");
                }
              }}
              onBlur={() => void commitMlEdit(row)}
              className={cn(
                drinkFieldBox(),
                "w-[4.25rem] text-center tabular-nums text-[#1D473B] dark:text-[#337d68]",
              )}
            />
          ) : (
            <button
              type="button"
              className={cn(otherDrinkRowQtyClass, "rounded px-0.5 underline-offset-2 hover:underline", qtyMuted && "opacity-60")}
              aria-label={`Editar ${Math.round(row.ml)} ml de ${row.name}`}
              onClick={() => {
                setEditingMlFoodId(row.foodId);
                setEditingMlValue(row.ml > 0 ? String(Math.round(row.ml)) : "");
              }}
            >
              {Math.round(row.ml)}ml
            </button>
          )}
          <span className={otherDrinkRowQtyClass} aria-hidden>
            {" · "}
          </span>
          <span className={otherDrinkRowKcalClass}>{fmt(row.kcal, 0)} kcal</span>
        </span>
        <button
          type="button"
          aria-label={row.favorite ? "Remover dos favoritos" : "Favoritar bebida"}
          onClick={() => void toggleFavorite(row.foodId)}
          className={cn("ml-auto", row.favorite ? "text-[#1D473B] dark:text-[#F25830]" : "text-[#1D473B] dark:text-[#F25830]")}
        >
          <Star
            className={cn("h-6 w-6", row.favorite ? "fill-current stroke-current" : "fill-none stroke-current")}
            strokeWidth={row.favorite ? 0 : 2}
          />
        </button>
      </li>
    );
  };

  return (
    <section className="rounded-3xl border border-[#4e5e59] bg-[#fdfbf8] p-5 dark:border-[#51322c] dark:bg-[#2b2b2b]">
      <h2 className="font-display text-xl font-medium text-[#191919] dark:text-[#F5F1E8]">Outras bebidas</h2>

      {rows.length > 0 && <ul className={otherDrinkListClass}>{rows.map(renderDrinkRow)}</ul>}

      <div className={cn("flex flex-wrap items-center gap-2", rows.length ? "mt-4" : "mt-4")}>
        <OtherDrinksBeveragePicker options={selectOptions} value={draftFoodId} onChange={setDraftFoodId} favoriteIds={favoriteSet} />
        <input
          aria-label="Quantidade em ml"
          inputMode="numeric"
          placeholder="ml"
          value={draftMl}
          onChange={(e) => setDraftMl(e.target.value.replace(/[^0-9]/g, ""))}
          className={cn(drinkFieldBox(), "w-[4.25rem] text-center text-[#4e5e59] placeholder:text-[#4e5e59]/60 dark:text-[#F5F1E8] dark:placeholder:text-[#F5F1E8]/60")}
        />
        <button
          type="button"
          className="h-10 shrink-0 rounded-lg bg-[#1D473B] px-4 font-display text-sm font-normal text-[#F5F1E8] dark:bg-[#337d68]"
          onClick={() => void submitDraft()}
        >
          Salvar
        </button>
        <button
          type="button"
          className="ml-auto h-9 rounded-lg border border-transparent bg-[#fdfbf8] px-2 font-display text-sm font-normal text-[#F25830] dark:bg-[#191919] dark:text-[#F25830]"
          onClick={() => setSearchOpen(true)}
        >
          Buscar bebida
        </button>
      </div>

      <OtherDrinksSearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        favoriteIds={favoriteSet}
        onPick={(food) => {
          setDraftFoodId(food.id);
        }}
      />
    </section>
  );
}

export function HydrationCard({ patientId, date, water, goal }: { patientId: string; date: string; water: number; goal: number }) {
  const refresh = useRefresh(patientId, date);
  const [added, setAdded] = useState<number[]>([]);
  const [custom, setCustom] = useState("");
  const [quickMl, saveQuickMl] = useWaterQuickMl();
  const [editingQuick, setEditingQuick] = useState(false);
  const [quickAddMarked, setQuickAddMarked] = useState(false);
  const [quickDraft, setQuickDraft] = useState("");
  const quickInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => setAdded([]), [date]);
  useEffect(() => {
    const openQuickEdit = () => {
      setQuickDraft(String(quickMl));
      setQuickAddMarked(true);
      setEditingQuick(true);
      document.querySelector('[data-tour="agua-card"]')?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    };
    window.addEventListener(WATER_QUICK_EDIT_EVT, openQuickEdit);
    return () => window.removeEventListener(WATER_QUICK_EDIT_EVT, openQuickEdit);
  }, [quickMl]);
  useLayoutEffect(() => {
    if (!editingQuick) return;
    const input = quickInputRef.current;
    if (!input) return;
    input.focus({ preventScroll: true });
    const end = input.value.length;
    input.setSelectionRange(end, end);
  }, [editingQuick]);
  const set = async (v: number) => {
    try { await upsertJournal(patientId, date, { water_ml: Math.max(0, v) }); refresh(); } catch (e) { toast.error((e as Error).message); }
  };
  const add = (ml: number) => { if (ml > 0) { setAdded((a) => [...a, ml]); set(water + ml); } };
  const undo = () => { const last = added[added.length - 1] ?? 250; setAdded((a) => a.slice(0, -1)); set(water - last); };
  const resetZoom = () => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!meta) return;
    const original = meta.content;
    meta.content = `${original}, maximum-scale=1`;
    window.setTimeout(() => { meta.content = original; }, 300);
  };
  const submitCustom = () => { resetZoom(); const ml = Math.round(Number(custom.replace(",", "."))); setCustom(""); if (ml > 0) add(ml); };
  const commitQuickEdit = () => {
    resetZoom();
    const n = parseWaterQuick(quickDraft);
    if (!n) {
      toast.error("Informe um valor entre 50 e 5000 ml");
      setEditingQuick(false);
      setQuickAddMarked(false);
      return;
    }
    saveQuickMl(n);
    setEditingQuick(false);
    setQuickAddMarked(false);
    toast.success(`Botão rápido: +${n} ml`);
  };
  const pct = goal ? Math.min(100, (water / goal) * 100) : 0;
  const pill = "h-9 w-[4.75rem] rounded-lg bg-[#F5F1E8] font-sans text-sm text-[#191919] dark:bg-[#191919] dark:text-[#F5F1E8]";
  return (
    <section className="rounded-3xl bg-[#1D473B] p-6 dark:bg-[#F25830]">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-medium leading-none text-[#F5F1E8] dark:text-[#191919]">Água</h2>
        <span className="font-display text-base leading-none text-[#F25830] dark:text-[#1D473B]">Meta: {fmt(goal / 1000, 2)} L</span>
      </div>
      <p className="mt-6 font-display text-5xl font-medium text-[#F5F1E8] dark:text-[#191919]">{fmt(water / 1000, 2)} L</p>
      <div className="mt-3 h-2.5 rounded-full bg-[#3e5f50] dark:bg-[#bc3a24]"><div className="h-2.5 rounded-full bg-[#F25830] transition-all dark:bg-[#1D473B]" style={{ width: `${pct}%` }} /></div>
      <div className="mt-6 flex items-center gap-2.5">
        <input aria-label="Quantidade em ml" inputMode="numeric" placeholder="ml" value={custom} onChange={(e) => setCustom(e.target.value.replace(/[^0-9]/g, ""))} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} onBlur={submitCustom}
          className={pill + " text-center outline-none placeholder:text-[#191919]/60 dark:placeholder:text-[#F5F1E8]/60"} />
        <div
          className={cn(
            "shrink-0 rounded-lg transition-[box-shadow]",
            (editingQuick || quickAddMarked) && "ring-2 ring-[#F25830] ring-offset-2 ring-offset-[#1D473B] dark:ring-[#1D473B] dark:ring-offset-[#F25830]",
          )}
        >
          {editingQuick ? (
            <input
              ref={quickInputRef}
              autoFocus
              aria-label="Quantidade do botão rápido em ml"
              inputMode="numeric"
              pattern="[0-9]*"
              enterKeyHint="done"
              value={quickDraft}
              onChange={(e) => setQuickDraft(e.target.value.replace(/[^0-9]/g, ""))}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") {
                  resetZoom();
                  setEditingQuick(false);
                  setQuickAddMarked(false);
                }
              }}
              onBlur={commitQuickEdit}
              className={pill + " text-base text-center outline-none"}
            />
          ) : (
            <button type="button" className={pill} onClick={() => add(quickMl)}>+{quickMl} ml</button>
          )}
        </div>
        <button type="button" className="h-9 w-[4.75rem] rounded-lg bg-[#F25830] font-display text-sm text-[#F5F1E8] dark:bg-[#1D473B]" onClick={() => add(Math.max(0, goal - water))}>Meta</button>
        <div className="ml-auto flex items-center gap-3">
          <button type="button" aria-label="Desfazer" disabled={!water} onClick={undo} className="text-[#F25830] disabled:opacity-40 dark:text-[#1D473B]"><Undo2 className="h-6 w-6" /></button>
        </div>
      </div>
    </section>
  );
}

export function WaterQuickAmountEditor() {
  return (
    <button
      type="button"
      aria-label="Editar quantidade do botão rápido de água"
      className="p-1 text-[#1D473B] dark:text-[#F25830]"
      onClick={() => requestWaterQuickEdit()}
    >
      <SquarePen className="h-5 w-5" />
    </button>
  );
}

export function NotesCard({ patientId, date, notes }: { patientId: string; date: string; notes: string | null }) {
  const refresh = useRefresh(patientId, date);
  const [text, setText] = useState(notes ?? "");
  useEffect(() => setText(notes ?? ""), [notes, date]);
  const save = async () => {
    try { await upsertJournal(patientId, date, { notes: text.trim() || null }); toast.success("Nota salva"); refresh(); } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><NotebookPen className="h-5 w-5 text-primary" />Notas do dia</h2>
      <Textarea rows={3} placeholder="Lembretes, observações ou dúvidas para o seu nutricionista" value={text} onChange={(e) => setText(e.target.value)} />
      <Button size="sm" onClick={save} disabled={text === (notes ?? "")}>Salvar nota</Button>
    </section>
  );
}

function PrepStepsDialog({ title, text, trigger }: { title: string; text: string | null | undefined; trigger: React.ReactNode }) {
  const steps = parseSteps(text);
  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="gap-0 rounded-none border-0 bg-[#F5F1E8] p-8 text-[#191919] dark:bg-[#191919] dark:text-[#F5F1E8] sm:rounded-none [&>button:last-child]:text-[#1D473B] dark:[&>button:last-child]:text-[#F25830] [&>button:last-child>svg]:h-6 [&>button:last-child>svg]:w-6">
        <DialogHeader className="mb-8 text-left"><DialogTitle className="pr-8 font-display text-2xl font-medium">{title}</DialogTitle></DialogHeader>
        {steps.length ? (
          <ol>{steps.map((step, i) => (
            <li key={i} className="flex items-center gap-6 border-b border-[#4e5e59] py-4 last:border-b-0 dark:border-[#51322c]">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1D473B] font-sans text-lg text-[#F5F1E8] dark:bg-[#F25830] dark:text-[#191919]">{i + 1}</span>
              <span className="text-justify font-sans text-base leading-snug">{step}</span>
            </li>
          ))}</ol>
        ) : <p className="text-sm opacity-70">Nenhum modo de preparo informado.</p>}
      </DialogContent>
    </Dialog>
  );
}
