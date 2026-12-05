import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CalendarRange, ChevronDown, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

type Week = {
  id: string; week_number: number; block_name: string | null; target_weight_kg: number | null;
  nutrition_notes: string | null; training_phase: string | null; training_split: string | null;
  cardio_goal_min: number | null; general_notes: string | null;
};

const num = (s: string) => { const n = parseFloat(s.replace(",", ".")); return Number.isNaN(n) ? null : n; };

/** Planejamento semanal da consultoria — exclusivo do profissional. */
export function ConsultancyPlanning({ patientId, focusCurrent }: { patientId: string; focusCurrent?: boolean }) {
  const qc = useQueryClient();
  const key = ["consultancy-weeks", patientId];
  const { data: weeks = [] } = useQuery({
    queryKey: key,
    queryFn: async (): Promise<Week[]> => {
      const { data, error } = await db.from("consultancy_weeks").select("*").eq("patient_id", patientId).order("week_number");
      if (error) throw error;
      return data ?? [];
    },
  });
  const [open, setOpen] = useState<string>("");
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focusCurrent || focused || weeks.length === 0) return;
    // Semana ativa = última semana já preenchida (ou a primeira, se nenhuma tiver dados)
    const filled = weeks.filter((w) => w.target_weight_kg != null || w.nutrition_notes || w.training_phase || w.training_split || w.cardio_goal_min != null || w.general_notes);
    setOpen((filled.at(-1) ?? weeks[0]!).id); setFocused(true);
  }, [focusCurrent, focused, weeks]);
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const addWeeks = async (count: number) => {
    const start = (weeks.at(-1)?.week_number ?? 0) + 1;
    const block = weeks.at(-1)?.block_name ?? null;
    const rows = Array.from({ length: count }, (_, i) => ({ patient_id: patientId, week_number: start + i, block_name: block }));
    const { error } = await db.from("consultancy_weeks").insert(rows);
    if (error) { toast.error(error.message); return; }
    refresh();
  };

  // Agrupa semanas consecutivas pelo nome do bloco
  const blocks: { name: string; weeks: Week[] }[] = [];
  for (const w of weeks) {
    const name = w.block_name || "Sem bloco definido";
    const last = blocks.at(-1);
    if (last && last.name === name) last.weeks.push(w); else blocks.push({ name, weeks: [w] });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><CalendarRange className="h-5 w-5 text-primary" />Planejamento da consultoria</h2>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => addWeeks(1)}><Plus className="h-4 w-4" />1 semana</Button>
          <Button size="sm" variant="outline" onClick={() => addWeeks(4)}><Plus className="h-4 w-4" />4 semanas</Button>
          {weeks.length === 0 && <Button size="sm" onClick={() => addWeeks(12)}>Criar 12 semanas</Button>}
        </div>
      </div>
      {weeks.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma semana planejada. Crie as semanas e agrupe em blocos (ex.: Semanas 1 a 4 — Adaptação).</p>}
      {blocks.map((b, bi) => (
        <div key={bi} className="space-y-2 border-l-2 border-accent pl-4">
          <p className="text-sm font-semibold text-accent">
            {b.name} · Semana{b.weeks.length > 1 ? "s" : ""} {b.weeks[0]!.week_number}{b.weeks.length > 1 ? ` a ${b.weeks.at(-1)!.week_number}` : ""}
          </p>
          {b.weeks.map((w) => (
            <WeekCard key={w.id} week={w} open={open === w.id} onToggle={() => setOpen(open === w.id ? "" : w.id)} onChange={refresh} />
          ))}
        </div>
      ))}
    </div>
  );
}

function WeekCard({ week, open, onToggle, onChange }: { week: Week; open: boolean; onToggle: () => void; onChange: () => void }) {
  const init = () => ({
    block_name: week.block_name ?? "", target_weight_kg: week.target_weight_kg?.toString() ?? "",
    nutrition_notes: week.nutrition_notes ?? "", training_phase: week.training_phase ?? "",
    training_split: week.training_split ?? "", cardio_goal_min: week.cardio_goal_min?.toString() ?? "",
    general_notes: week.general_notes ?? "",
  });
  const [f, setF] = useState(init);
  const set = (k: keyof ReturnType<typeof init>, v: string) => setF({ ...f, [k]: v });
  const save = async () => {
    const { error } = await db.from("consultancy_weeks").update({
      block_name: f.block_name || null, target_weight_kg: num(f.target_weight_kg),
      nutrition_notes: f.nutrition_notes || null, training_phase: f.training_phase || null,
      training_split: f.training_split || null, cardio_goal_min: num(f.cardio_goal_min),
      general_notes: f.general_notes || null,
    }).eq("id", week.id);
    if (error) { toast.error(error.message); return; }
    toast.success(`Semana ${week.week_number} salva`);
    onChange();
  };
  const remove = async () => {
    if (!confirm(`Excluir a semana ${week.week_number}?`)) return;
    await db.from("consultancy_weeks").delete().eq("id", week.id);
    onChange();
  };
  const summary = [week.target_weight_kg != null && `Meta ${week.target_weight_kg} kg`, week.training_phase, week.cardio_goal_min != null && `Cardio ${week.cardio_goal_min} min`].filter(Boolean).join(" · ");
  return (
    <div className="rounded-lg border bg-card">
      <button type="button" onClick={onToggle} className="flex w-full items-center justify-between gap-2 p-3 text-left">
        <span className="text-sm"><span className="font-semibold">Semana {week.week_number}</span>{summary && <span className="ml-2 text-muted-foreground">{summary}</span>}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="space-y-4 border-t p-4">
          <div><Label>Bloco / mesociclo</Label><Input value={f.block_name} onChange={(e) => set("block_name", e.target.value)} placeholder="Fase de adaptação / déficit calórico" /></div>
          <div className="space-y-2">
            <p className="text-sm font-semibold">Estratégia nutricional & calórica</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div><Label>Meta de peso da semana (kg)</Label><Input inputMode="decimal" value={f.target_weight_kg} onChange={(e) => set("target_weight_kg", e.target.value)} /></div>
            </div>
            <Textarea value={f.nutrition_notes} onChange={(e) => set("nutrition_notes", e.target.value)} placeholder="Ex.: reduzir 200 kcal de carboidrato / iniciar carb cycling" />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold">Estratégia e programação de treino</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div><Label>Bloco / fase de treino</Label><Input value={f.training_phase} onChange={(e) => set("training_phase", e.target.value)} placeholder="Hipertrofia" /></div>
              <div><Label>Volume / frequência</Label><Input value={f.training_split} onChange={(e) => set("training_split", e.target.value)} placeholder="ABCDE" /></div>
              <div><Label>Cardio na semana (min)</Label><Input inputMode="decimal" value={f.cardio_goal_min} onChange={(e) => set("cardio_goal_min", e.target.value)} /></div>
            </div>
          </div>
          <div><Label>Observações gerais & checklist</Label><Textarea value={f.general_notes} onChange={(e) => set("general_notes", e.target.value)} placeholder="Exames laboratoriais, manipulados, suplementação, rotina..." /></div>
          <div className="flex justify-between">
            <Button variant="ghost" size="sm" onClick={remove}><Trash2 className="h-4 w-4" />Excluir</Button>
            <Button size="sm" onClick={save}>Salvar semana</Button>
          </div>
        </div>
      )}
    </div>
  );
}
