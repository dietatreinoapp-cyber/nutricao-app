import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Target, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import {
  type CoachGuidelineDraft,
  type CoachMetaDraft,
  type DiaryMetaCategory,
  type DiaryMetaPeriod,
  type PatientDiaryGuidelineRow,
  type PatientDiaryMetaRow,
  coachGuidelineBullets,
  isMissingCoachGoalsTableError,
  normalizeCoachGuidelineBody,
  normalizeCoachMetaBody,
  validateCoachGuidelinesDraft,
  validateCoachMetasDraft,
} from "@/lib/monitoring";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

const PERIODS: { value: DiaryMetaPeriod; label: string }[] = [
  { value: "dia", label: "Diária" },
  { value: "semana", label: "Semanal" },
  { value: "mês", label: "Mensal" },
];

const CATEGORIES: { value: DiaryMetaCategory; label: string }[] = [
  { value: "dieta", label: "Dieta" },
  { value: "treino", label: "Treino" },
];

function emptyMeta(): CoachMetaDraft {
  return { category: "dieta", period: "semana", body: "" };
}

function emptyGuideline(): CoachGuidelineDraft {
  return { category: "dieta", body: "" };
}

export function PatientDiaryCoachGoals({ patientId }: { patientId: string }) {
  const qc = useQueryClient();
  const [metas, setMetas] = useState<CoachMetaDraft[]>([emptyMeta()]);
  const [guidelines, setGuidelines] = useState<CoachGuidelineDraft[]>([emptyGuideline()]);
  const [busy, setBusy] = useState(false);

  const { data, isLoading } = useQuery({
    enabled: !!patientId,
    queryKey: ["patient-diary-coach-goals", patientId],
    queryFn: async () => {
      const [metaRes, guideRes] = await Promise.all([
        db
          .from("patient_diary_metas")
          .select("id, category, period, body, sort_order")
          .eq("patient_id", patientId)
          .order("sort_order")
          .order("created_at"),
        db
          .from("patient_diary_guidelines")
          .select("id, category, body, sort_order")
          .eq("patient_id", patientId)
          .order("sort_order")
          .order("created_at"),
      ]);
      const needsMigration =
        isMissingCoachGoalsTableError(metaRes.error) || isMissingCoachGoalsTableError(guideRes.error);
      if (needsMigration) {
        return { metas: [] as PatientDiaryMetaRow[], guidelines: [] as PatientDiaryGuidelineRow[], needsMigration: true };
      }
      if (metaRes.error) throw metaRes.error;
      if (guideRes.error) throw guideRes.error;
      return {
        metas: (metaRes.data ?? []) as PatientDiaryMetaRow[],
        guidelines: (guideRes.data ?? []) as PatientDiaryGuidelineRow[],
        needsMigration: false,
      };
    },
  });

  useEffect(() => {
    if (!data) return;
    setMetas(
      data.metas.length
        ? data.metas.map((row) => ({
            id: row.id,
            category: row.category,
            period: row.period,
            body: row.body,
          }))
        : [emptyMeta()],
    );
    setGuidelines(
      data.guidelines.length
        ? data.guidelines.map((row) => ({
            id: row.id,
            category: row.category,
            body: row.body,
          }))
        : [emptyGuideline()],
    );
  }, [data]);

  const save = async () => {
    const metaRows = metas.map((row) => ({ ...row, body: row.body.trim() })).filter((row) => row.body.length > 0);
    const guideRows = guidelines
      .map((row) => ({ ...row, body: row.body.trim() }))
      .filter((row) => row.body.length > 0);
    const metaErr = validateCoachMetasDraft(metaRows);
    if (metaErr) {
      toast.error(metaErr);
      return;
    }
    const guideErr = validateCoachGuidelinesDraft(guideRows);
    if (guideErr) {
      toast.error(guideErr);
      return;
    }
    setBusy(true);
    try {
      const { error: delMeta } = await db.from("patient_diary_metas").delete().eq("patient_id", patientId);
      if (delMeta) throw delMeta;
      const { error: delGuide } = await db.from("patient_diary_guidelines").delete().eq("patient_id", patientId);
      if (delGuide) throw delGuide;
      const now = new Date().toISOString();
      if (metaRows.length) {
        const { error } = await db.from("patient_diary_metas").insert(
          metaRows.map((row, index) => ({
            patient_id: patientId,
            category: row.category,
            period: row.period,
            body: normalizeCoachMetaBody(row.body),
            sort_order: index,
            updated_at: now,
          })),
        );
        if (error) throw error;
      }
      if (guideRows.length) {
        const { error } = await db.from("patient_diary_guidelines").insert(
          guideRows.map((row, index) => ({
            patient_id: patientId,
            category: row.category,
            body: normalizeCoachGuidelineBody(row.body),
            sort_order: index,
            updated_at: now,
          })),
        );
        if (error) throw error;
      }
      toast.success("Metas e diretrizes salvas para o aluno");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["patient-diary-coach-goals", patientId] }),
        qc.invalidateQueries({ queryKey: ["patient-diary-guidelines", patientId] }),
        qc.invalidateQueries({ queryKey: ["diary-patient-metas", patientId] }),
      ]);
    } catch (e) {
      const err = e as { message?: string; code?: string };
      if (isMissingCoachGoalsTableError(err)) {
        toast.error("As tabelas ainda não existem no Supabase. Aplique a migration 20261211120000_patient_diary_coach_goals.");
      } else {
        toast.error(err.message?.trim() || "Não foi possível salvar");
      }
    } finally {
      setBusy(false);
    }
  };

  if (isLoading) {
    return <div className="min-h-32 animate-pulse rounded-lg border bg-muted/20" aria-busy="true" />;
  }

  return (
    <section className="space-y-6 rounded-lg border p-4">
      <div>
        <h2 className="font-display text-lg font-semibold">Metas e diretrizes no Diário</h2>
        <p className="text-sm text-muted-foreground">
          O aluno vê estas metas na aba Peso do Diário (lista detalhada) e as diretrizes junto às orientações de dieta e treino.
          Metas personalizadas não alteram o anel de progresso automático do carrossel.
        </p>
        {data?.needsMigration ? (
          <p className="mt-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-100">
            O banco ainda não tem as tabelas deste recurso. Rode a migration{" "}
            <code className="text-xs">20261211120000_patient_diary_coach_goals.sql</code> no Supabase para poder salvar.
          </p>
        ) : null}
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Target className="h-4 w-4 text-primary" />
            Metas
          </h3>
          <Button type="button" size="sm" variant="outline" onClick={() => setMetas((rows) => [...rows, emptyMeta()])}>
            <Plus className="mr-1 h-4 w-4" />
            Adicionar
          </Button>
        </div>
        <div className="space-y-3">
          {metas.map((row, index) => (
            <div key={row.id ?? `meta-${index}`} className="grid gap-2 rounded-md border bg-muted/20 p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
              <CategorySelect label="Categoria" value={row.category} onChange={(category) => setMetas((rows) => rows.map((r, i) => (i === index ? { ...r, category } : r)))} />
              <PeriodSelect value={row.period} onChange={(period) => setMetas((rows) => rows.map((r, i) => (i === index ? { ...r, period } : r)))} />
              <div>
                <Label>Descrição</Label>
                <Input
                  value={row.body}
                  onChange={(e) => setMetas((rows) => rows.map((r, i) => (i === index ? { ...r, body: e.target.value } : r)))}
                  placeholder="Ex.: Priorizar proteína no pós-treino"
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="self-end"
                aria-label="Remover meta"
                disabled={metas.length <= 1}
                onClick={() => setMetas((rows) => (rows.length <= 1 ? [emptyMeta()] : rows.filter((_, i) => i !== index)))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Diretrizes</h3>
          <Button type="button" size="sm" variant="outline" onClick={() => setGuidelines((rows) => [...rows, emptyGuideline()])}>
            <Plus className="mr-1 h-4 w-4" />
            Adicionar
          </Button>
        </div>
        <div className="space-y-3">
          {guidelines.map((row, index) => (
            <div key={row.id ?? `guide-${index}`} className="grid gap-2 rounded-md border bg-muted/20 p-3 sm:grid-cols-[1fr_2fr_auto]">
              <CategorySelect
                label="Área"
                value={row.category}
                onChange={(category) => setGuidelines((rows) => rows.map((r, i) => (i === index ? { ...r, category } : r)))}
              />
              <div>
                <Label>Texto (uma orientação por linha)</Label>
                <Textarea
                  rows={3}
                  value={row.body}
                  onChange={(e) => setGuidelines((rows) => rows.map((r, i) => (i === index ? { ...r, body: e.target.value } : r)))}
                  placeholder={"Evitar álcool na semana\nDormir ao menos 7h"}
                />
                {row.body.trim() ? (
                  <p className="mt-1 text-xs text-muted-foreground">{coachGuidelineBullets(row.body).length} linha(s) para o aluno</p>
                ) : null}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="self-end"
                aria-label="Remover diretriz"
                disabled={guidelines.length <= 1}
                onClick={() => setGuidelines((rows) => (rows.length <= 1 ? [emptyGuideline()] : rows.filter((_, i) => i !== index)))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      </div>
      <Button type="button" disabled={busy} onClick={() => void save()}>
        Salvar metas e diretrizes
      </Button>
    </section>
  );
}

function CategorySelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: DiaryMetaCategory;
  onChange: (value: DiaryMetaCategory) => void;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <select className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" value={value} onChange={(e) => onChange(e.target.value as DiaryMetaCategory)}>
        {CATEGORIES.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function PeriodSelect({ value, onChange }: { value: DiaryMetaPeriod; onChange: (value: DiaryMetaPeriod) => void }) {
  return (
    <div>
      <Label>Período</Label>
      <select className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" value={value} onChange={(e) => onChange(e.target.value as DiaryMetaPeriod)}>
        {PERIODS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}