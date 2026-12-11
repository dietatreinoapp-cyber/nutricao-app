import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { cardioProgress, exerciseProgress, performedCardioTypes, performedExercises, performedGroups, type ProgressLog } from "@/lib/workout-progress";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const fmt = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const selectCls = "mt-1 h-11 w-full rounded-md border bg-background px-3 text-sm text-foreground";
const axis = { fill: "var(--muted-foreground)", fontSize: 11 };
const tip = { background: "var(--popover)", border: "1px solid var(--border)", color: "var(--popover-foreground)" };

/** Progressão dos treinos sincronizados do app de treino (Musculação / Cardio). */
export function WorkoutProgress({ patientId, embedDiaryPeso }: { patientId: string; /** Slide Peso do Diário: sem legenda abaixo de Musculação. */ embedDiaryPeso?: boolean }) {
  const { data: logs = [] } = useQuery({
    queryKey: ["workout-progress", patientId],
    queryFn: async () => {
      const res = await db.from("workout_logs").select("log_date, activity, minutes, details").eq("patient_id", patientId).order("log_date").limit(2000);
      if (res.error) throw res.error;
      return (res.data ?? []) as ProgressLog[];
    },
  });
  const [mode, setMode] = useState<"forca" | "cardio">("forca");
  const [group, setGroup] = useState("");
  const [exercise, setExercise] = useState("");
  const [cardioType, setCardioType] = useState("");
  const groups = useMemo(() => performedGroups(logs), [logs]);
  const exercises = useMemo(() => (group ? performedExercises(logs, group) : []), [logs, group]);
  const data = useMemo(() => (exercise ? exerciseProgress(logs, exercise).map((p) => ({ ...p, label: fmt(p.date) })) : []), [logs, exercise]);
  const cardioTypes = useMemo(() => performedCardioTypes(logs), [logs]);
  const cardio = useMemo(() => (cardioType ? cardioProgress(logs, cardioType).map((p) => ({ ...p, label: fmt(p.date) })) : []), [logs, cardioType]);

  return (
    <section className="space-y-4 rounded-lg border p-4">
      <h3 className="font-display font-semibold">Progressão dos treinos</h3>
      <div className="grid grid-cols-2 gap-2">
        {([["forca", "Musculação"], ["cardio", "Cardio"]] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}
            className={`h-11 rounded-md text-sm font-medium ${mode === k ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>{l}</button>
        ))}
      </div>
      {mode === "forca" ? (
        <>
          {!embedDiaryPeso ? (
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Evolução de carga e repetições em todas as fichas</p>
          ) : null}
          {!groups.length ? <p className="text-sm text-muted-foreground">Nenhum exercício de musculação registrado ainda.</p> : (
            <label className="block text-xs text-muted-foreground">Grupamento muscular
              <select aria-label="Grupamento muscular" className={selectCls} value={group} onChange={(e) => { setGroup(e.target.value); setExercise(""); }}>
                <option value="">Selecione</option>{groups.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </label>
          )}
          {group && (
            <label className="block text-xs text-muted-foreground">Exercício
              <select aria-label="Exercício" className={selectCls} value={exercise} onChange={(e) => setExercise(e.target.value)}>
                <option value="">Selecione</option>{exercises.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          )}
          {exercise && data.length > 0 && (
            <div className="rounded-lg border bg-card p-3">
              <div className="h-64 w-full"><ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" /><XAxis dataKey="label" tick={axis} />
                  <YAxis yAxisId="kg" tick={axis} /><YAxis yAxisId="reps" orientation="right" tick={axis} />
                  <Tooltip contentStyle={tip} /><Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line yAxisId="kg" type="monotone" dataKey="kg" name="Carga (kg)" stroke="var(--accent)" strokeWidth={2} dot={{ r: 3 }} />
                  <Line yAxisId="reps" type="monotone" dataKey="reps" name="Reps" stroke="var(--foreground)" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer></div>
              <p className="mt-2 text-xs text-muted-foreground">{data.length} {data.length === 1 ? "treino" : "treinos"} · maior carga e maior número de repetições de cada treino</p>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Evolução do cardio em todas as fichas</p>
          {!cardioTypes.length ? <p className="text-sm text-muted-foreground">Nenhum cardio registrado ainda.</p> : (
            <label className="block text-xs text-muted-foreground">Modalidade
              <select aria-label="Modalidade de cardio" className={selectCls} value={cardioType} onChange={(e) => setCardioType(e.target.value)}>
                <option value="">Selecione</option>{cardioTypes.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
          )}
          {cardioType && cardio.length > 0 && (
            <div className="rounded-lg border bg-card p-3">
              <div className="h-64 w-full"><ResponsiveContainer width="100%" height="100%">
                <LineChart data={cardio} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" /><XAxis dataKey="label" tick={axis} />
                  <YAxis yAxisId="min" tick={axis} /><YAxis yAxisId="km" orientation="right" tick={axis} />
                  <Tooltip contentStyle={tip} /><Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line yAxisId="min" type="monotone" dataKey="minutes" name="Minutos" stroke="var(--accent)" strokeWidth={2} dot={{ r: 3 }} />
                  <Line yAxisId="km" type="monotone" dataKey="km" name="Distância (km)" stroke="var(--foreground)" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer></div>
              <p className="mt-2 text-xs text-muted-foreground">{cardio.length} {cardio.length === 1 ? "sessão" : "sessões"} de {cardioType}</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
