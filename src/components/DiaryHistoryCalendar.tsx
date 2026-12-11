import { WorkoutSheet } from "@/components/WorkoutHistory";
import * as React from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { LogItem } from "@/lib/diary-log";
import { ptBR } from "date-fns/locale";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toISODate } from "@/lib/diary";
import { DailyNotes } from "@/components/DailyNotes";

// O cliente gerado não inclui todas as tabelas usadas pelo Diário.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

type DatedRow = { log_date?: string; logged_on?: string };

function fromIso(value: string) {
  const [year = 0, month = 1, day = 1] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** Calendário do histórico: reúne todos os registros do paciente sem alterar os dados. */
export function DiaryHistoryCalendar({
  patientId,
  selected,
  onSelect,
  readOnly = false,
  afterCalendar,
}: {
  patientId: string;
  readOnly?: boolean;
  selected: Date;
  onSelect: (date: Date) => void;
  afterCalendar?: React.ReactNode;
}) {
  const [month, setMonth] = useState(
    () => new Date(selected.getFullYear(), selected.getMonth(), 1),
  );
  const { data: rows = [] } = useQuery({
    queryKey: ["diary-history-days", patientId],
    queryFn: async (): Promise<DatedRow[]> => {
      const [journal, meals, workouts, weights] = await Promise.all([
        db.from("daily_journal").select("log_date").eq("patient_id", patientId).limit(2000),
        db.from("daily_meal_logs").select("log_date").eq("patient_id", patientId).limit(5000),
        db.from("workout_logs").select("log_date").eq("patient_id", patientId).limit(2000),
        db.from("weight_logs").select("logged_on").eq("patient_id", patientId).limit(2000),
      ]);
      for (const result of [journal, meals, workouts, weights]) {
        if (result.error) throw result.error;
      }
      return [journal, meals, workouts, weights].flatMap((result) => result.data ?? []);
    },
  });

  useEffect(() => {
    setMonth(new Date(selected.getFullYear(), selected.getMonth(), 1));
  }, [selected.getFullYear(), selected.getMonth()]);

  const historyDays = useMemo(() => {
    const unique = new Set(
      rows.map((row) => row.log_date ?? row.logged_on).filter((day): day is string => Boolean(day)),
    );
    return [...unique].map(fromIso);
  }, [rows]);

  const selectedLabel = new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(selected);

  const monthLabel = (() => {
    const label = month.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    return label.charAt(0).toLocaleUpperCase("pt-BR") + label.slice(1);
  })();

  const shiftMonth = (delta: number) => {
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));
  };

  return (
    <section
      aria-label="Histórico do Diário"
      className={
        readOnly
          ? "grid items-start gap-6 md:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]"
          : "space-y-5"
      }
    >
      <div className="relative w-full overflow-hidden rounded-3xl bg-hero p-6 text-hero-foreground shadow-sm">
        <h2 className="font-display text-2xl font-medium leading-none text-[#F5F1E8] dark:text-[#191919]">Histórico</h2>
        <div className="mt-6 mb-5 flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-10 w-10 shrink-0 rounded-full border-0 bg-transparent text-hero-foreground shadow-none hover:bg-transparent hover:text-hero-foreground/75"
            aria-label="Ir para o mês anterior"
            onClick={() => shiftMonth(-1)}
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <p className="min-w-0 flex-1 text-center font-display text-xl font-medium sm:text-2xl">{monthLabel}</p>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-10 w-10 shrink-0 rounded-full border-0 bg-transparent text-hero-foreground shadow-none hover:bg-transparent hover:text-hero-foreground/75"
            aria-label="Ir para o próximo mês"
            onClick={() => shiftMonth(1)}
          >
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>
        <Calendar
          mode="single"
          locale={ptBR}
          weekStartsOn={1}
          selected={selected}
          month={month}
          onMonthChange={setMonth}
          onSelect={(date) => date && onSelect(date)}
          showOutsideDays={false}
          hideNavigation
          modifiers={{ hasHistory: historyDays }}
          modifiersClassNames={{
            hasHistory:
              "after:absolute after:bottom-1 after:left-1/2 after:h-0.5 after:w-5 after:-translate-x-1/2 after:rounded-full after:bg-accent dark:after:bg-hero-fill",
          }}
          formatters={{
            formatCaption: () => "",
            formatWeekdayName: (date) =>
              date
                .toLocaleDateString("pt-BR", { weekday: "short" })
                .charAt(0)
                .toLocaleUpperCase("pt-BR"),
          }}
          classNames={{
            root: "relative w-full bg-transparent p-0",
            months: "relative w-full",
            month: "relative w-full gap-4",
            month_caption: "hidden",
            caption_label: "hidden",
            month_grid: "w-full table-fixed border-collapse",
            weekdays: "mb-2 flex w-full",
            weekday: "flex-1 font-sans text-sm font-normal text-hero-foreground/60",
            week: "mt-1 flex w-full",
            day: "group/day relative flex flex-1 items-center justify-center aspect-square h-full p-0 text-center font-sans text-base text-hero-foreground",
            today: "rounded-xl",
            day_button:
              "mx-auto rounded-xl font-sans text-base text-hero-foreground hover:bg-hero-foreground/10 hover:text-hero-foreground data-[selected-single=true]:rounded-xl data-[selected-single=true]:bg-accent data-[selected-single=true]:text-primary-foreground dark:data-[selected-single=true]:bg-hero-fill dark:data-[selected-single=true]:text-primary-foreground",
          }}
          className="w-full bg-transparent p-0 text-hero-foreground shadow-none [--cell-size:2.5rem] sm:[--cell-size:3rem]"
        />
      </div>
      {afterCalendar}
      <div className="space-y-5">
        <div className="h-px w-full rounded-full bg-header-line" />
        <h2 className="font-display text-xl font-medium text-ink sm:text-2xl">{selectedLabel}</h2>
        <HistoryBox title="Dieta">
          <DietSheet patientId={patientId} date={toISODate(selected)} readOnly={readOnly} />
        </HistoryBox>
        <HistoryBox title="Treino">
          <WorkoutSheet
            patientId={patientId}
            date={toISODate(selected)}
            readOnly={readOnly}
            onDateChange={onSelect}
          />
        </HistoryBox>
        {readOnly ? (
          <HistoryBox title="Notas">
            <NotesSheet patientId={patientId} date={toISODate(selected)} />
          </HistoryBox>
        ) : (
          <DailyNotes patientId={patientId} date={toISODate(selected)} readOnly={false} />
        )}
      </div>
    </section>
  );
}

function HistoryBox({ title, children }: { title: string; children?: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="overflow-x-hidden overflow-y-visible rounded-2xl border border-[#4e5e59] bg-[#fdfbf8] dark:border-[#51322c] dark:bg-[#2b2b2b]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-5 py-4 text-left"
      >
        <span className="font-display text-lg font-normal text-ink">{title}</span>
        <ChevronDown
          className={
            "h-5 w-5 text-accent transition-transform dark:text-hero-fill " +
            (open ? "rotate-180" : "")
          }
        />
      </button>
      {open && <div className="px-5 pb-5">{children ?? "Sem dados registrados"}</div>}
    </div>
  );
}

const EDIT_WINDOW_MS = 48 * 60 * 60 * 1000;
const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");

function historyMealTitle(name: string) {
  const trimmed = name.trim();
  if (!trimmed) return trimmed;
  return trimmed.charAt(0).toLocaleUpperCase("pt-BR") + trimmed.slice(1);
}
type SheetLog = {
  id: string;
  meal_name: string;
  items: LogItem[];
  kcal: number;
  created_at: string;
};

/** Ficha “Dieta”: refeições salvas no dia, com edição/exclusão por até 48h após o registro. */
function DietSheet({
  patientId,
  date,
  readOnly,
}: {
  patientId: string;
  date: string;
  readOnly: boolean;
}) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const key = ["diary-history-sheet", patientId, date];
  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [meals, journal] = await Promise.all([
        db
          .from("daily_meal_logs")
          .select("id, meal_name, items, kcal, created_at")
          .eq("patient_id", patientId)
          .eq("log_date", date)
          .order("created_at"),
        db
          .from("daily_journal")
          .select("water_ml")
          .eq("patient_id", patientId)
          .eq("log_date", date)
          .maybeSingle(),
      ]);
      if (meals.error) throw meals.error;
      return {
        meals: (meals.data ?? []) as SheetLog[],
        water: Number(journal.data?.water_ml ?? 0),
      };
    },
  });
  if (isLoading) return <p className="font-sans text-sm text-ink">Carregando…</p>;
  const meals = (data?.meals ?? [])
    .map((m) => ({ ...m, items: (m.items ?? []).filter((i) => !i.omitted) }))
    .filter((m) => m.items.length > 0);
  const water = data?.water ?? 0;
  if (meals.length === 0 && water <= 0)
    return <p className="font-sans text-sm text-ink">Sem dados registrados</p>;
  const editable = (m: SheetLog) =>
    !readOnly && Date.now() - new Date(m.created_at).getTime() <= EDIT_WINDOW_MS;
  const anyEditable = meals.some(editable);
  const total = meals.reduce((s, m) => s + m.items.reduce((a, i) => a + Number(i.kcal || 0), 0), 0);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries();
  };

  const removeItem = async (m: SheetLog, index: number) => {
    const all = data?.meals.find((x) => x.id === m.id)?.items ?? [];
    const target = m.items[index];
    const items = all.filter((i) => i !== target);
    const res =
      items.length === 0
        ? await db.from("daily_meal_logs").delete().eq("id", m.id)
        : await db
            .from("daily_meal_logs")
            .update({
              items,
              kcal: items.reduce((a, i) => a + (i.omitted ? 0 : Number(i.kcal || 0)), 0),
              carbs: items.reduce((a, i) => a + (i.omitted ? 0 : Number(i.carbs || 0)), 0),
              protein: items.reduce((a, i) => a + (i.omitted ? 0 : Number(i.protein || 0)), 0),
              fat: items.reduce((a, i) => a + (i.omitted ? 0 : Number(i.fat || 0)), 0),
              fiber: items.reduce((a, i) => a + (i.omitted ? 0 : Number(i.fiber || 0)), 0),
            })
            .eq("id", m.id);
    if (res.error) {
      toast.error("Não foi possível alterar o registro.");
      return;
    }
    refresh();
  };
  const removeAll = async () => {
    const ids = meals.filter(editable).map((m) => m.id);
    if (ids.length === 0 || !window.confirm("Excluir as refeições registradas neste dia?")) return;
    const res = await db.from("daily_meal_logs").delete().in("id", ids);
    if (res.error) {
      toast.error("Não foi possível excluir.");
      return;
    }
    toast.success("Registros excluídos.");
    setEditing(false);
    refresh();
  };

  return (
    <div>
      {anyEditable && (
        <div className="-mt-1 mb-4 flex gap-3 text-[#1D473B] dark:text-[#F25830]">
          <button
            type="button"
            aria-label={editing ? "Concluir edição" : "Editar registros"}
            onClick={() => setEditing((v) => !v)}
          >
            {editing ? <X className="h-6 w-6" /> : <Pencil className="h-6 w-6" />}
          </button>
          <button type="button" aria-label="Excluir registros" onClick={removeAll}>
            <Trash2 className="h-6 w-6" />
          </button>
        </div>
      )}
      <div className="pl-4 sm:pl-6">
        {meals.map((m) => (
          <div
            key={m.id}
            className="border-b border-[#4e5e59] py-3 first:pt-0 dark:border-[#51322c]"
          >
            <h3 className="font-display text-base font-medium text-[#1D473B] dark:text-[#337d68]">
              {historyMealTitle(m.meal_name)}
            </h3>
            <ul className="mt-1 space-y-0.5">
              {m.items.map((i, idx) => (
                <li
                  key={idx}
                  className="flex items-center justify-between gap-3 font-sans text-sm text-ink"
                >
                  <span className="min-w-0 truncate">{i.name}</span>
                  <span className="flex shrink-0 items-center gap-2 tabular-nums">
                    {fmt(Number(i.grams))}g · {fmt(Number(i.kcal))} kcal
                    {editing && editable(m) && (
                      <button
                        type="button"
                        aria-label={`Remover ${i.name}`}
                        onClick={() => removeItem(m, idx)}
                        className="text-[#1D473B] dark:text-[#F25830]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-0.5 text-right font-display text-sm font-medium text-[#1D473B] dark:text-[#337d68]">
              {fmt(m.items.reduce((a, i) => a + Number(i.kcal || 0), 0))} kcal
            </p>
          </div>
        ))}
        <div className="space-y-0.5 pt-3 text-right font-display text-base sm:text-lg font-medium">
          <p className="whitespace-nowrap text-[#F25830]">
            Total de calorias consumidas:{" "}
            <span className="text-[#1D473B] dark:text-[#337d68]">{fmt(total)} kcal</span>
          </p>
          <p className="text-[#F25830]">
            Ingestão de água:{" "}
            <span className="text-[#1D473B] dark:text-[#337d68]">
              {(water / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} L
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}

/** Nota escrita pelo paciente no dia (somente leitura). */
/** Todas as notas do paciente (com data); as do dia selecionado ficam em destaque. */
function NotesSheet({ patientId, date }: { patientId: string; date: string }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ["diary-history-notes-all", patientId],
    queryFn: async () => {
      const [n, j] = await Promise.all([
        db.from("daily_notes").select("id,log_date,content,created_at").eq("patient_id", patientId),
        db
          .from("daily_journal")
          .select("id,log_date,notes,created_at")
          .eq("patient_id", patientId)
          .not("notes", "is", null),
      ]);
      if (n.error) throw n.error;
      if (j.error) throw j.error;
      const rows = [
        ...(n.data as { id: string; log_date: string; content: string; created_at: string }[]),
        ...(j.data as { id: string; log_date: string; notes: string; created_at: string }[])
          .filter((r) => r.notes?.trim())
          .map((r) => ({
            id: r.id,
            log_date: r.log_date,
            content: r.notes.trim(),
            created_at: r.created_at,
          })),
      ];
      return rows.sort(
        (a, b) => b.log_date.localeCompare(a.log_date) || b.created_at.localeCompare(a.created_at),
      );
    },
  });
  if (isLoading) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (!data.length)
    return <p className="text-sm text-muted-foreground">Nenhuma nota registrada.</p>;
  const fmt = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("pt-BR");
  return (
    <ul className="space-y-3">
      {data.map((n) => {
        const active = n.log_date === date;
        return (
          <li
            key={n.id}
            data-active={active || undefined}
            className={
              "rounded-xl border px-4 py-3 " +
              (active
                ? "border-[#1D473B] bg-[#1D473B]/10 dark:border-[#F25830] dark:bg-[#F25830]/15"
                : "border-border opacity-80")
            }
          >
            <p
              className={
                "font-sans text-xs " +
                (active
                  ? "font-semibold text-[#1D473B] dark:text-[#F25830]"
                  : "text-muted-foreground")
              }
            >
              {fmt(n.log_date)}
            </p>
            <p className="mt-1 whitespace-pre-line break-words font-sans text-sm text-ink">
              {n.content}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
