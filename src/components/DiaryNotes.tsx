import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ptBR } from "date-fns/locale";
import { NotebookPen } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Calendar } from "@/components/ui/calendar";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const br = (d: string) => d.split("-").reverse().join("/");
const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromIso = (s: string) => { const [y = 0, m = 1, d = 1] = s.split("-").map(Number); return new Date(y, m - 1, d); };

type NoteRow = { log_date: string; notes: string | null };

/** Notas do Diário com calendário: dias com nota ficam marcados; mostra a nota do dia escolhido. */
export function DiaryNotes({ patientId }: { patientId: string }) {
  const { data: notes = [] } = useQuery({
    queryKey: ["diary-notes", patientId],
    queryFn: async (): Promise<NoteRow[]> => {
      const { data, error } = await db
        .from("daily_journal")
        .select("log_date, notes")
        .eq("patient_id", patientId)
        .not("notes", "is", null)
        .order("log_date", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return (data ?? []).filter((n: NoteRow) => n.notes?.trim());
    },
  });
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => { if (!selected && notes.length) setSelected(notes[0]!.log_date); }, [notes, selected]);
  const noteDays = useMemo(() => notes.map((n) => fromIso(n.log_date)), [notes]);
  if (!notes.length) return null;
  const current = notes.find((n) => n.log_date === selected);
  return (
    <section className="space-y-3 rounded-lg border p-4">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
        <NotebookPen className="h-5 w-5 text-primary" />Notas do diário
      </h2>
      <div className="flex flex-col gap-4 md:flex-row">
        <Calendar
          mode="single"
          locale={ptBR}
          {...(selected ? { selected: fromIso(selected), defaultMonth: fromIso(selected) } : {})}
          onSelect={(d) => d && setSelected(toIso(d))}
          modifiers={{ hasNote: noteDays }}
          modifiersClassNames={{ hasNote: "font-bold text-accent underline decoration-2 underline-offset-4" }}
          className="rounded-md border"
        />
        <div className="flex-1 text-sm">
          {selected && <span className="text-xs font-semibold uppercase tracking-wide text-accent">{br(selected)}</span>}
          {current ? <p className="whitespace-pre-line">{current.notes}</p> : <p className="text-muted-foreground">Sem nota neste dia. Os dias marcados no calendário têm notas.</p>}
        </div>
      </div>
    </section>
  );
}
