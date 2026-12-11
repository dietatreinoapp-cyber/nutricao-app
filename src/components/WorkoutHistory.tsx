import { useEffect, useState, type CSSProperties } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { ACTIVITIES_MET, importedWorkoutMet, toISODate } from "@/lib/diary";
import { useKeyboardViewport } from "@/hooks/use-keyboard-viewport";
import { resetIosInputZoom } from "@/lib/ios-input-zoom";
import { cn } from "@/lib/utils";
import {
  cardioPace,
  editedWorkoutKcal,
  formatCardioLine,
  formatSets,
  isCardio,
  updateWorkoutSet,
  workoutGroupKey,
  workoutTitle,
  type WorkoutDetails,
  type WorkoutExercise,
} from "@/lib/workout-report";

// O cliente gerado não inclui todas as colunas usadas pelo Diário.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

type SheetWorkout = {
  id: string;
  activity: string;
  minutes: number;
  kcal: number;
  created_at: string;
  log_date: string;
  met: number;
  weight_kg: number;
  source: string;
  external_id: string | null;
  details: WorkoutDetails | null;
};

type WorkoutGroup = { key: string; main: SheetWorkout; cardios: SheetWorkout[] };
type CardioDraft = {
  id: string | null;
  external_id: string | null;
  source: string;
  met: number;
  weightKg: number;
  activity: string;
  minutes: string;
  distance: string;
  note: string;
};

const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");
const strength = (w: SheetWorkout) => w.activity === "Musculação" || !isCardio(w.details);
const numberValue = (raw: string) => (raw.trim() ? Number(raw.replace(",", ".")) : null);
const validDistance = (raw: string) => {
  const value = numberValue(raw);
  return value == null || (Number.isFinite(value) && value >= 0);
};

function localDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function groupWorkouts(list: SheetWorkout[]): WorkoutGroup[] {
  const groups = new Map<string, WorkoutGroup>();
  for (const workout of list) {
    const key = workoutGroupKey(workout);
    const current = groups.get(key);
    if (!current) {
      groups.set(key, { key, main: workout, cardios: [] });
    } else if (strength(workout) && !strength(current.main)) {
      groups.set(key, { key, main: workout, cardios: [current.main, ...current.cardios] });
    } else {
      current.cardios.push(workout);
    }
  }
  return [...groups.values()];
}

function ActivitySelect({
  value,
  onChange,
  label,
  cardio = false,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  cardio?: boolean;
}) {
  const options = ACTIVITIES_MET.filter((item) => !cardio || item.name !== "Musculação").map(
    (item) => item.name,
  );
  const all = [...new Set([value, ...options].filter(Boolean))];
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-10 w-full rounded-md border border-input bg-background px-3 font-sans text-base text-foreground md:text-sm"
    >
      {all.map((item) => (
        <option key={item} value={item}>
          {item}
        </option>
      ))}
    </select>
  );
}

/** Full-screen editor on small screens (Histórico + iOS visualViewport when the page scrolled). */
function useMobileHistoryWorkoutDialogStyle(enabled: boolean): {
  mobile: boolean;
  style: CSSProperties | undefined;
} {
  const [style, setStyle] = useState<CSSProperties>();
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const mq = window.matchMedia("(max-width: 639px)");
    const apply = () => setMobile(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !mobile) {
      setStyle(undefined);
      return;
    }
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      setStyle({
        position: "fixed",
        top: viewport.offsetTop,
        left: viewport.offsetLeft,
        width: viewport.width,
        height: viewport.height,
        maxHeight: viewport.height,
        maxWidth: viewport.width,
        transform: "none",
      });
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, [enabled, mobile]);

  return { mobile: enabled && mobile, style: enabled && mobile ? style : undefined };
}

function WorkoutEditor({
  patientId,
  group,
  onCancel,
  onSaved,
  variant = "default",
}: {
  patientId: string;
  group: WorkoutGroup;
  onCancel: () => void;
  onSaved: (date: string) => void;
  variant?: "default" | "historySheet";
}) {
  const main = group.main;
  const mainIsCardio = !strength(main);
  const [performedAt, setPerformedAt] = useState(localDateTime(main.created_at));
  const [activity, setActivity] = useState(main.activity);
  const [minutes, setMinutes] = useState(String(main.minutes));
  const [distance, setDistance] = useState(
    main.details?.distance_km ? String(main.details.distance_km) : "",
  );
  const [exercises, setExercises] = useState<WorkoutExercise[]>(() =>
    (main.details?.exercises ?? []).map((exercise) => ({
      ...exercise,
      sets: exercise.sets.map((set) => ({ ...set })),
    })),
  );
  const [note, setNote] = useState(main.details?.note ?? "");
  const [cardios, setCardios] = useState<CardioDraft[]>(() =>
    group.cardios.map((cardio) => ({
      id: cardio.id,
      external_id: cardio.external_id,
      source: cardio.source,
      met: cardio.met,
      weightKg: Number(cardio.weight_kg),
      activity: cardio.activity,
      minutes: String(cardio.minutes),
      distance: cardio.details?.distance_km ? String(cardio.details.distance_km) : "",
      note: cardio.details?.note ?? "",
    })),
  );
  const [busy, setBusy] = useState(false);
  const centeredStyle = useKeyboardViewport(true);
  const historyViewport = useMobileHistoryWorkoutDialogStyle(variant === "historySheet");
  const dialogStyle: CSSProperties | undefined =
    variant === "historySheet"
      ? historyViewport.mobile
        ? (historyViewport.style ?? { position: "fixed", transform: "none" })
        : centeredStyle
      : centeredStyle;
  const historyFullscreenMobile = variant === "historySheet" && historyViewport.mobile;
  const clearInputZoom = () => {
    (document.activeElement as HTMLElement | null)?.blur();
    resetIosInputZoom();
  };

  const updateCardio = (index: number, patch: Partial<CardioDraft>) => {
    setCardios((current) =>
      current.map((cardio, i) => (i === index ? { ...cardio, ...patch } : cardio)),
    );
  };

  const addCardio = () => {
    const first = ACTIVITIES_MET.find((item) => item.name !== "Musculação")!;
    setCardios((current) => [
      ...current,
      {
        id: null,
        external_id: null,
        source: main.source,
        met: first.met,
        weightKg: Number(main.weight_kg),
        activity: first.name,
        minutes: "",
        distance: "",
        note: "",
      },
    ]);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const performed = new Date(performedAt);
    const mainMinutes = numberValue(minutes);
    const mainKcal =
      mainMinutes == null
        ? null
        : editedWorkoutKcal(activity, mainMinutes, Number(main.weight_kg), Number(main.met));
    if (
      !performedAt ||
      Number.isNaN(performed.getTime()) ||
      mainMinutes == null ||
      mainKcal == null ||
      (mainIsCardio && !validDistance(distance))
    ) {
      toast.error("Confira a data, a hora, a duração e a distância do treino.");
      return;
    }
    for (const cardio of cardios) {
      const cardioMinutes = numberValue(cardio.minutes);
      if (
        cardioMinutes == null ||
        !validDistance(cardio.distance) ||
        editedWorkoutKcal(cardio.activity, cardioMinutes, cardio.weightKg, cardio.met) == null
      ) {
        toast.error("Confira a modalidade, os minutos e a distância do cardio.");
        return;
      }
    }

    setBusy(true);
    const createdAt = performed.toISOString();
    const logDate = toISODate(performed);
    const mainDistance = mainIsCardio ? numberValue(distance) : null;
    const mainDetails: WorkoutDetails = {
      ...main.details,
      kind: mainIsCardio ? "cardio" : "strength",
      note: note.trim() || null,
      ...(mainIsCardio
        ? {
            title: `Cardio (${activity})`,
            distance_km: mainDistance,
            pace: cardioPace(mainMinutes, mainDistance, activity),
          }
        : { exercises }),
    };

    try {
      const mainResult = await db
        .from("workout_logs")
        .update({
          log_date: logDate,
          created_at: createdAt,
          activity,
          met: importedWorkoutMet(activity, Number(main.met)),
          minutes: mainMinutes,
          kcal: mainKcal,
          details: mainDetails,
        })
        .eq("id", main.id)
        .eq("patient_id", patientId);
      if (mainResult.error) throw mainResult.error;

      const keptIds = new Set(cardios.flatMap((cardio) => (cardio.id ? [cardio.id] : [])));
      const removedIds = group.cardios
        .filter((cardio) => !keptIds.has(cardio.id))
        .map((cardio) => cardio.id);
      if (removedIds.length) {
        const removed = await db
          .from("workout_logs")
          .delete()
          .in("id", removedIds)
          .eq("patient_id", patientId);
        if (removed.error) throw removed.error;
      }

      const usedExternalIds = new Set(
        cardios.flatMap((cardio) => (cardio.external_id ? [cardio.external_id] : [])),
      );
      for (const cardio of cardios) {
        const cardioMinutes = numberValue(cardio.minutes)!;
        const cardioDistance = numberValue(cardio.distance);
        const kcal = editedWorkoutKcal(
          cardio.activity,
          cardioMinutes,
          cardio.weightKg,
          cardio.met,
        )!;
        const details: WorkoutDetails = {
          kind: "cardio",
          title: `Cardio (${cardio.activity})`,
          distance_km: cardioDistance,
          pace: cardioPace(cardioMinutes, cardioDistance, cardio.activity),
          note: cardio.note.trim() || null,
        };
        if (cardio.id) {
          const result = await db
            .from("workout_logs")
            .update({
              log_date: logDate,
              created_at: createdAt,
              activity: cardio.activity,
              met: importedWorkoutMet(cardio.activity, cardio.met),
              minutes: cardioMinutes,
              kcal,
              details,
            })
            .eq("id", cardio.id)
            .eq("patient_id", patientId);
          if (result.error) throw result.error;
        } else {
          let externalId: string | null = null;
          if (main.external_id) {
            externalId = `${main.external_id}-cardio`;
            let suffix = 2;
            while (usedExternalIds.has(externalId))
              externalId = `${main.external_id}-cardio-${suffix++}`;
            usedExternalIds.add(externalId);
          }
          const result = await db.from("workout_logs").insert({
            patient_id: patientId,
            log_date: logDate,
            created_at: createdAt,
            activity: cardio.activity,
            met: importedWorkoutMet(cardio.activity, cardio.met),
            minutes: cardioMinutes,
            weight_kg: cardio.weightKg,
            kcal,
            source: main.source,
            external_id: externalId,
            details,
          });
          if (result.error) throw result.error;
        }
      }
      toast.success("Treino atualizado.");
      clearInputZoom();
      onSaved(logDate);
    } catch {
      toast.error("Não foi possível salvar todas as alterações. Tente novamente.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogContent
      style={dialogStyle}
      className={cn(
        "flex max-h-[90dvh] w-full max-w-2xl flex-col gap-4 overflow-hidden bg-card text-ink sm:rounded-2xl",
        historyFullscreenMobile &&
          "max-sm:fixed max-sm:inset-0 max-sm:z-50 max-sm:h-[100dvh] max-sm:w-full max-sm:max-w-none max-sm:!translate-x-0 max-sm:!translate-y-0 max-sm:overflow-x-hidden max-sm:rounded-none max-sm:border-0 max-sm:p-4 max-sm:pt-[max(1rem,env(safe-area-inset-top))] max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] max-sm:data-[state=open]:zoom-in-100 max-sm:data-[state=closed]:zoom-out-100",
      )}
      onOpenAutoFocus={(event) => event.preventDefault()}
    >
      <DialogHeader className="shrink-0">
        <DialogTitle className="font-display text-xl">Editar treino</DialogTitle>
        <DialogDescription>
          Altere o horário, as séries, o cardio e as observações deste registro.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={save} className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain pr-1">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="font-sans text-xs text-muted-foreground">
            Data e hora
            <Input
              required
              type="datetime-local"
              aria-label="Data e hora do treino"
              className="mt-1 h-11"
              value={performedAt}
              onChange={(event) => setPerformedAt(event.target.value)}
            />
          </label>
          <label className="font-sans text-xs text-muted-foreground">
            Duração (minutos)
            <Input
              required
              inputMode="decimal"
              aria-label="Duração do treino em minutos"
              className="mt-1 h-11"
              value={minutes}
              onChange={(event) => setMinutes(event.target.value)}
            />
          </label>
        </div>

        {mainIsCardio && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="font-sans text-xs text-muted-foreground">
              Modalidade
              <div className="mt-1">
                <ActivitySelect
                  cardio
                  label="Modalidade do treino"
                  value={activity}
                  onChange={setActivity}
                />
              </div>
            </label>
            <label className="font-sans text-xs text-muted-foreground">
              Distância (km)
              <Input
                inputMode="decimal"
                aria-label="Distância do treino em km"
                className="mt-1 h-11"
                value={distance}
                onChange={(event) => setDistance(event.target.value)}
              />
            </label>
          </div>
        )}

        {!mainIsCardio &&
          exercises.map((exercise, exerciseIndex) => (
            <fieldset
              key={`${exercise.name}-${exerciseIndex}`}
              className="rounded-xl border border-border p-3"
            >
              <legend className="px-1 font-display text-sm font-medium text-accent dark:text-hero-fill">
                {exercise.name}
              </legend>
              <div className="space-y-2">
                {exercise.sets.map((set, setIndex) => (
                  <div key={setIndex} className="grid grid-cols-[2rem_1fr_1fr] items-end gap-2">
                    <span className="pb-3 text-center font-sans text-xs text-muted-foreground">
                      {setIndex + 1}ª
                    </span>
                    <label className="font-sans text-xs text-muted-foreground">
                      Carga (kg)
                      <Input
                        inputMode="decimal"
                        aria-label={`${exercise.name} série ${setIndex + 1} carga`}
                        className="mt-1"
                        value={set.kg ?? ""}
                        onChange={(event) =>
                          setExercises((current) =>
                            updateWorkoutSet(
                              current,
                              exerciseIndex,
                              setIndex,
                              "kg",
                              event.target.value,
                            ),
                          )
                        }
                      />
                    </label>
                    <label className="font-sans text-xs text-muted-foreground">
                      Repetições
                      <Input
                        inputMode="numeric"
                        aria-label={`${exercise.name} série ${setIndex + 1} repetições`}
                        className="mt-1"
                        value={set.reps ?? ""}
                        onChange={(event) =>
                          setExercises((current) =>
                            updateWorkoutSet(
                              current,
                              exerciseIndex,
                              setIndex,
                              "reps",
                              event.target.value,
                            ),
                          )
                        }
                      />
                    </label>
                  </div>
                ))}
              </div>
            </fieldset>
          ))}

        {!mainIsCardio && (
          <section className="space-y-3 rounded-xl border border-border p-3">
            <h3 className="font-display text-base font-medium text-accent dark:text-hero-fill">
              Cardio pós-treino
            </h3>
            {cardios.map((cardio, index) => (
              <fieldset
                key={cardio.id ?? `novo-${index}`}
                className="space-y-3 rounded-lg bg-muted/40 p-3"
              >
                <div className="flex items-center justify-between">
                  <legend className="font-sans text-sm font-medium">Cardio {index + 1}</legend>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remover cardio ${index + 1}`}
                    onClick={() => setCardios((current) => current.filter((_, i) => i !== index))}
                  >
                    <Trash2 />
                  </Button>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="font-sans text-xs text-muted-foreground sm:col-span-1">
                    Modalidade
                    <div className="mt-1">
                      <ActivitySelect
                        cardio
                        label={`Modalidade do cardio ${index + 1}`}
                        value={cardio.activity}
                        onChange={(value) => updateCardio(index, { activity: value })}
                      />
                    </div>
                  </label>
                  <label className="font-sans text-xs text-muted-foreground">
                    Minutos
                    <Input
                      required
                      inputMode="decimal"
                      aria-label={`Minutos do cardio ${index + 1}`}
                      className="mt-1"
                      value={cardio.minutes}
                      onChange={(event) => updateCardio(index, { minutes: event.target.value })}
                    />
                  </label>
                  <label className="font-sans text-xs text-muted-foreground">
                    Distância (km)
                    <Input
                      inputMode="decimal"
                      aria-label={`Distância do cardio ${index + 1}`}
                      className="mt-1"
                      value={cardio.distance}
                      onChange={(event) => updateCardio(index, { distance: event.target.value })}
                    />
                  </label>
                </div>
                <label className="block font-sans text-xs text-muted-foreground">
                  Observação do cardio
                  <Textarea
                    maxLength={1000}
                    aria-label={`Observação do cardio ${index + 1}`}
                    className="mt-1"
                    value={cardio.note}
                    onChange={(event) => updateCardio(index, { note: event.target.value })}
                  />
                </label>
              </fieldset>
            ))}
            <Button type="button" variant="secondary" onClick={addCardio}>
              <Plus />
              Adicionar cardio pós-treino
            </Button>
          </section>
        )}

        <label className="block font-sans text-xs text-muted-foreground">
          Observações gerais do treino
          <Textarea
            maxLength={1000}
            aria-label="Observações gerais do treino"
            className="mt-1 min-h-24 text-base md:text-sm"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Como você se sentiu, ajustes ou orientações"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            disabled={busy}
            className="bg-primary text-primary-foreground dark:bg-hero-fill dark:text-primary-foreground"
          >
            <Check />
            {busy ? "Salvando…" : "Salvar alterações"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              clearInputZoom();
              onCancel();
            }}
          >
            Cancelar
          </Button>
        </div>
      </form>
    </DialogContent>
  );
}

/** Card “Hoje” / “Ontem” do Diário (Apenas Dieta), com a mesma edição do Histórico. */
export function WorkoutDayCard({
  title,
  patientId,
  date,
  readOnly,
  onDateChange,
  hideWhenEmpty = false,
}: {
  title: string;
  patientId: string;
  date: string;
  readOnly: boolean;
  onDateChange: (date: Date) => void;
  hideWhenEmpty?: boolean;
}) {
  const qc = useQueryClient();
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const key = ["diary-history-workouts", patientId, date];
  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const res = await db
        .from("workout_logs")
        .select(
          "id, activity, minutes, kcal, created_at, log_date, met, weight_kg, source, external_id, details",
        )
        .eq("patient_id", patientId)
        .eq("log_date", date)
        .order("created_at");
      if (res.error) throw res.error;
      return (res.data ?? []) as SheetWorkout[];
    },
  });
  const list = data ?? [];
  if (isLoading) {
    return (
      <div className="rounded-2xl border border-[#4e5e59] bg-[#fdfbf8] p-5 dark:border-[#51322c] dark:bg-[#2b2b2b]">
        <h3 className="font-display text-lg font-normal text-ink">{title}</h3>
        <p className="mt-3 font-sans text-sm text-muted-foreground">Carregando…</p>
      </div>
    );
  }
  if (hideWhenEmpty && list.length === 0) return null;
  const groups = groupWorkouts(list);
  const total = list.reduce((sum, workout) => sum + Number(workout.kcal || 0), 0);
  const editing = groups.find((group) => group.key === editingKey) ?? null;
  const refresh = () => {
    void qc.invalidateQueries();
  };

  const remove = async (group: WorkoutGroup) => {
    if (
      !window.confirm(
        `Excluir o registro "${group.main.activity}"${group.cardios.length ? " e seu cardio" : ""}?`,
      )
    )
      return;
    const ids = [group.main, ...group.cardios].map((workout) => workout.id);
    const res = await db.from("workout_logs").delete().in("id", ids).eq("patient_id", patientId);
    if (res.error) {
      toast.error("Não foi possível excluir.");
      return;
    }
    toast.success("Treino excluído.");
    setEditingKey(null);
    refresh();
  };

  return (
    <div className="rounded-2xl border border-[#4e5e59] bg-[#fdfbf8] p-5 dark:border-[#51322c] dark:bg-[#2b2b2b]">
      <h3 className="font-display text-lg font-normal text-ink">{title}</h3>
      {groups.length === 0 ? (
        <p className="mt-3 font-sans text-sm text-muted-foreground">Sem dados registrados</p>
      ) : (
        <div className="mt-3">
          {groups.map((group, groupIndex) => {
            const main = group.main;
            const titleLine = workoutTitle(main.activity, main.details);
            const entries = [main, ...group.cardios];
            return (
              <div key={group.key}>
                {groupIndex > 0 && (
                  <div className="my-3 h-px w-full bg-[#4e5e59] dark:bg-[#51322c]" />
                )}
                {entries.map((workout, entryIndex) => {
                  const isMain = entryIndex === 0;
                  const line = strength(workout)
                    ? `${fmt(Number(workout.minutes))} min`
                    : formatCardioLine(workout.minutes, workout.details);
                  return (
                    <div key={workout.id} className={entryIndex > 0 ? "mt-3" : undefined}>
                      {entryIndex > 0 && (
                        <div className="mb-3 h-px w-full bg-[#4e5e59] dark:bg-[#51322c]" />
                      )}
                      <p className="font-display text-base font-medium text-[#1D473B] dark:text-[#337d68]">
                        {isMain ? titleLine.main : workout.activity}
                      </p>
                      <p className="mt-0.5 font-sans text-sm text-ink">{line}</p>
                      <div className="mt-3 flex items-center justify-between gap-3">
                        <p className="font-display text-sm font-medium">
                          <span className="text-[#1D473B] dark:text-[#337d68]">
                            Gasto calórico estimado:{" "}
                          </span>
                          <span className="text-[#F25830]">{fmt(Number(workout.kcal))} kcal</span>
                        </p>
                        {!readOnly && isMain && (
                          <div className="flex shrink-0 gap-1 text-[#1D473B] dark:text-[#F25830]">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Editar treino ${main.activity}`}
                              onClick={() => setEditingKey(group.key)}
                            >
                              <Pencil />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Excluir treino ${main.activity}`}
                              onClick={() => void remove(group)}
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
          <div className="mt-3 h-px w-full bg-[#4e5e59] dark:bg-[#51322c]" />
          <p className="mt-3 text-right font-display text-base font-medium sm:text-lg">
            <span className="text-[#1D473B] dark:text-[#337d68]">
              Total de gasto calórico estimado:{" "}
            </span>
            <span className="text-[#F25830]">{fmt(total)} kcal</span>
          </p>
        </div>
      )}

      <Dialog
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) {
            resetIosInputZoom();
            setEditingKey(null);
          }
        }}
      >
        {editing && (
          <WorkoutEditor
            key={editing.key}
            patientId={patientId}
            group={editing}
            onCancel={() => setEditingKey(null)}
            onSaved={(newDate) => {
              setEditingKey(null);
              refresh();
              const [year = 0, month = 1, day = 1] = newDate.split("-").map(Number);
              onDateChange(new Date(year, month - 1, day));
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

/** Ficha “Treino”: sessões do dia, incluindo o cardio pós-treino no mesmo relatório. */
export function WorkoutSheet({
  patientId,
  date,
  readOnly,
  onDateChange,
}: {
  patientId: string;
  date: string;
  readOnly: boolean;
  onDateChange: (date: Date) => void;
}) {
  const qc = useQueryClient();
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const key = ["diary-history-workouts", patientId, date];
  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const res = await db
        .from("workout_logs")
        .select(
          "id, activity, minutes, kcal, created_at, log_date, met, weight_kg, source, external_id, details",
        )
        .eq("patient_id", patientId)
        .eq("log_date", date)
        .order("created_at");
      if (res.error) throw res.error;
      return (res.data ?? []) as SheetWorkout[];
    },
  });
  if (isLoading) return <p className="font-sans text-sm text-ink">Carregando…</p>;
  const list = data ?? [];
  if (list.length === 0) return <p className="font-sans text-sm text-ink">Sem dados registrados</p>;
  const groups = groupWorkouts(list);
  const total = list.reduce((sum, workout) => sum + Number(workout.kcal || 0), 0);
  const editing = groups.find((group) => group.key === editingKey) ?? null;
  const refresh = () => {
    void qc.invalidateQueries();
  };

  const remove = async (group: WorkoutGroup) => {
    if (
      !window.confirm(
        `Excluir o registro "${group.main.activity}"${group.cardios.length ? " e seu cardio" : ""}?`,
      )
    )
      return;
    const ids = [group.main, ...group.cardios].map((workout) => workout.id);
    const res = await db.from("workout_logs").delete().in("id", ids).eq("patient_id", patientId);
    if (res.error) {
      toast.error("Não foi possível excluir.");
      return;
    }
    toast.success("Treino excluído.");
    setEditingKey(null);
    refresh();
  };

  return (
    <div className="pl-1 sm:pl-4">
      {groups.map((group) => {
        const main = group.main;
        const title = workoutTitle(main.activity, main.details);
        const time = new Intl.DateTimeFormat("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date(main.created_at));
        return (
          <article key={group.key} className="border-b border-border py-4 first:pt-0">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-medium text-accent dark:text-hero-fill">
                  {title.main}
                </h3>
                <p className="mt-0.5 font-sans text-xs text-muted-foreground">{time}</p>
              </div>
              {!readOnly && (
                <div className="flex shrink-0 gap-1 text-primary dark:text-hero-fill">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Editar treino ${main.activity}`}
                    onClick={() => setEditingKey(group.key)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Excluir treino ${main.activity}`}
                    onClick={() => void remove(group)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              )}
            </div>

            {strength(main) ? (
              <ul className="mt-2 space-y-2">
                {(main.details?.exercises ?? []).map((exercise, index) => (
                  <li
                    key={`${exercise.name}-${index}`}
                    className="max-w-lg border-b border-border pb-2"
                  >
                    <p className="font-sans text-sm font-medium text-hero-fill">{exercise.name}</p>
                    <p className="font-sans text-sm text-ink">{formatSets(exercise.sets)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 font-sans text-sm text-ink">
                {formatCardioLine(main.minutes, main.details)}
              </p>
            )}
            {main.details?.note && (
              <p className="mt-2 whitespace-pre-line font-sans text-sm text-muted-foreground">
                <span className="font-medium text-ink">Observações: </span>
                {main.details.note}
              </p>
            )}

            {group.cardios.map((cardio) => (
              <section key={cardio.id} className="mt-3 border-t border-border pt-3">
                <h4 className="font-display text-sm font-medium text-accent dark:text-hero-fill">
                  {cardio.activity}
                </h4>
                <p className="mt-1 font-sans text-sm text-ink">
                  {formatCardioLine(cardio.minutes, cardio.details)}
                </p>
                {cardio.details?.note && (
                  <p className="mt-1 whitespace-pre-line font-sans text-xs text-muted-foreground">
                    {cardio.details.note}
                  </p>
                )}
              </section>
            ))}

            <div className="mt-3 space-y-1 font-display text-sm font-medium">
              {[main, ...group.cardios].map((workout) => (
                <p key={workout.id} className="flex items-baseline justify-between gap-3">
                  <span className="text-[#1D473B] dark:text-[#337d68]">
                    {workout.activity} - Gasto calórico estimado:
                  </span>
                  <span className="shrink-0 text-[#F25830]">
                    {fmt(Number(workout.kcal))} kcal
                  </span>
                </p>
              ))}
            </div>
          </article>
        );
      })}
      <p className="flex items-baseline justify-between gap-3 pt-3 font-display text-base font-medium sm:text-lg">
        <span className="text-[#1D473B] dark:text-[#337d68]">Total de gasto calórico estimado:</span>
        <span className="shrink-0 text-[#F25830]">{fmt(total)} kcal</span>
      </p>

      <Dialog
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) {
            resetIosInputZoom();
            setEditingKey(null);
          }
        }}
      >
        {editing && (
          <WorkoutEditor
            key={editing.key}
            variant="historySheet"
            patientId={patientId}
            group={editing}
            onCancel={() => setEditingKey(null)}
            onSaved={(newDate) => {
              setEditingKey(null);
              refresh();
              const [year = 0, month = 1, day = 1] = newDate.split("-").map(Number);
              onDateChange(new Date(year, month - 1, day));
            }}
          />
        )}
      </Dialog>
    </div>
  );
}
