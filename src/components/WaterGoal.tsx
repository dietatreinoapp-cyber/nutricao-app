import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Droplets } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export function useWaterGoal(patientId: string) {
  return useQuery({
    queryKey: ["water-goal", patientId],
    queryFn: async (): Promise<number | null> => {
      const { data, error } = await db.from("patients").select("daily_water_goal_ml").eq("id", patientId).maybeSingle();
      if (error) throw error;
      return data?.daily_water_goal_ml ?? null;
    },
  });
}

export function useWaterGuidelines(patientId: string) {
  return useQuery({
    queryKey: ["water-guidelines", patientId],
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await db.from("patients").select("water_guidelines").eq("id", patientId).maybeSingle();
      if (error) return null;
      return data?.water_guidelines ?? null;
    },
  });
}

export function WaterGoal({ patientId, canEdit }: { patientId: string; canEdit: boolean }) {
  const qc = useQueryClient();
  const { data: goal } = useWaterGoal(patientId);
  const { data: guidelines } = useWaterGuidelines(patientId);
  const [value, setValue] = useState<string | null>(null);
  const [notes, setNotes] = useState<string | null>(null);
  const notesValue = notes ?? guidelines ?? "";
  const saveNotes = async () => {
    const { error } = await db.from("patients").update({ water_guidelines: notesValue.trim() || null }).eq("id", patientId);
    if (error) { toast.error(error.message); return; }
    toast.success("Observações de ingestão hídrica salvas");
    setNotes(null);
    qc.invalidateQueries({ queryKey: ["water-guidelines", patientId] });
  };
  const v = value ?? (goal ? String(goal) : "");
  const save = async () => {
    const raw = parseFloat(v.replace(",", "."));
    if (!raw || raw <= 0) { toast.error("Informe a meta de água"); return; }
    const ml = Math.round(raw < 20 ? raw * 1000 : raw); // aceita litros (ex: 3,5) ou ml
    const { error } = await db.from("patients").update({ daily_water_goal_ml: ml }).eq("id", patientId);
    if (error) { toast.error(error.message); return; }
    toast.success("Meta de água salva");
    setValue(null);
    qc.invalidateQueries({ queryKey: ["water-goal", patientId] });
    qc.invalidateQueries({ queryKey: ["my-patient"] });
  };
  if (!canEdit) return (
    <section className="rounded-lg border p-4 space-y-3">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Droplets className="h-5 w-5 text-primary" />Observações de ingestão hídrica</h2>
      {guidelines ? <p className="whitespace-pre-line text-sm text-muted-foreground">{guidelines}</p> : <p className="text-sm text-muted-foreground">Nenhuma orientação do seu nutricionista ainda.</p>}
    </section>
  );
  return (
    <section className="rounded-lg border p-4 space-y-3">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Droplets className="h-5 w-5 text-primary" />Meta de água diária</h2>
      {goal ? (
        <p className="text-sm font-semibold">{goal.toLocaleString("pt-BR")} ml/dia ({(goal / 1000).toLocaleString("pt-BR")} L)</p>
      ) : <p className="text-sm text-muted-foreground">Nenhuma meta definida (padrão 3 L).</p>}
      {canEdit && (
        <div className="flex flex-wrap items-end gap-3">
          <div><Label>Meta (ml ou L)</Label><Input className="w-40" value={v} onChange={(e) => setValue(e.target.value)} placeholder="3500 ou 3,5" inputMode="decimal" /></div>
          <Button onClick={save}>Salvar meta</Button>
        </div>
      )}
      <div className="space-y-2 border-t pt-3">
        <p className="font-display text-sm font-medium">Observações de ingestão hídrica</p>
        {canEdit ? (
          <>
            <Textarea rows={3} value={notesValue} onChange={(e) => setNotes(e.target.value)} placeholder="Dicas e orientações de consumo de água para o paciente" />
            <Button size="sm" variant="outline" onClick={saveNotes}>Salvar observações</Button>
          </>
        ) : guidelines ? <p className="whitespace-pre-line text-sm text-muted-foreground">{guidelines}</p> : <p className="text-sm text-muted-foreground">Nenhuma orientação do seu nutricionista ainda.</p>}
      </div>
    </section>
  );
}
