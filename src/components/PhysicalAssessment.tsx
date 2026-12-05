import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ChevronDown, ClipboardList, Pencil, Trash2 } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { ageFrom, fmt } from "@/lib/nutrition";
import { CIRCUMFERENCES, SKINFOLDS, pollock7 } from "@/lib/body-assessment";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AssessmentCompare, AssessmentPhotos } from "@/components/AssessmentExtras";
import { AssessmentReport } from "@/components/AssessmentReport";

function useAssessments(patientId?: string) {
  return useQuery({
    queryKey: ["assessments", patientId],
    enabled: !!patientId,
    queryFn: async () => {
      const { data, error } = await supabase.from("physical_assessments").select("*").eq("patient_id", patientId!).order("assessed_on", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

type Patient = { id: string; full_name: string; birth_date: string | null; age: number | null; sex: string | null; height_cm: number | null; weight_kg: number | null };

export function PhysicalAssessment({ patient, isProfessional = false }: { patient: Patient; isProfessional?: boolean }) {
  const qc = useQueryClient();
  const { data: list = [] } = useAssessments(patient?.id);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [weight, setWeight] = useState("");
  const [circ, setCirc] = useState<Record<string, string>>({});
  const [folds, setFolds] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [openId, setOpenId] = useState("");
  const [editingId, setEditingId] = useState("");
  const str = (o: unknown) => Object.fromEntries(Object.entries((o as Record<string, number>) ?? {}).map(([k, v]) => [k, String(v).replace(".", ",")]));
  function startEdit(a: (typeof list)[number]) {
    setEditingId(a.id); setDate(a.assessed_on);
    setWeight(a.weight_kg != null ? String(a.weight_kg).replace(".", ",") : "");
    setCirc(str(a.circumferences)); setFolds(str(a.skinfolds)); setNotes(a.notes ?? ""); setOpen(true);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function resetForm() {
    setEditingId(""); setWeight(""); setCirc({}); setFolds({}); setNotes("");
    setDate(new Date().toISOString().slice(0, 10));
  }
  // Referência: avaliação imediatamente anterior pela data da avaliação (lista em ordem decrescente).
  const prev = list.find((a) => a.assessed_on < date && a.id !== editingId);
  const hint = (v: number | null | undefined, cur: string, unit: string) => {
    if (v == null) return null;
    const n = cur ? Number(cur.replace(",", ".")) : NaN;
    const d = Number.isFinite(n) ? n - Number(v) : null;
    return <span className="mt-0.5 block text-[11px] text-muted-foreground">Ant: {fmt(Number(v), 1)} {unit}{d != null && ` · Δ ${d > 0 ? "+" : ""}${fmt(d, 1)}`}</span>;
  };

  const age = ageFrom(patient.birth_date) ?? patient.age;
  const toNums = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "").map(([k, v]) => [k, Number(v.replace(",", "."))]));
  const bf = pollock7(toNums(folds), age, patient.sex);

  async function save() {
    setSaving(true);
    try {
      const w = weight ? Number(weight.replace(",", ".")) : null;
      const payload = { assessed_on: date, weight_kg: w, circumferences: toNums(circ), skinfolds: toNums(folds), body_fat_pct: bf, notes: notes || null };
      const { error } = editingId
        ? await supabase.from("physical_assessments").update(payload).eq("id", editingId)
        : await supabase.from("physical_assessments").insert({ patient_id: patient.id, ...payload });
      if (error) throw error;
      if (w != null) {
        const { error: wErr } = await supabase.from("weight_logs").upsert(
          { patient_id: patient.id, logged_on: date, weight_kg: w },
          { onConflict: "patient_id,logged_on" },
        );
        if (wErr) throw wErr;
      }
      toast.success(editingId ? "Avaliação atualizada" : "Avaliação salva");
      resetForm(); setOpen(false);
      qc.invalidateQueries({ queryKey: ["assessments"] });
      qc.invalidateQueries({ queryKey: ["weight-logs"] });
    } catch (e) {
      toast.error("Não foi possível salvar: " + (e as Error).message);
    } finally { setSaving(false); }
  }

  async function remove(id: string) {
    if (!confirm("Excluir esta avaliação?")) return;
    await supabase.from("physical_assessments").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["assessments"] });
  }

  const dateLabel = (d: string) => new Date(d + "T12:00").toLocaleDateString("pt-BR");
  const asc = [...list].reverse();
  const chartData = asc.map((a) => ({
    date: dateLabel(a.assessed_on).slice(0, 5),
    peso: a.weight_kg,
    gordura: a.body_fat_pct,
  }));
  const fmtDelta = (d: number | null, unit: string) =>
    d == null ? "—" : `${d > 0 ? "+" : ""}${fmt(d, 1)} ${unit}`;
  const deltaClass = (d: number | null) =>
    d == null ? "text-muted-foreground" : d > 0 ? "text-accent" : d < 0 ? "text-primary" : "text-muted-foreground";

  return (
    <div className="space-y-8">
      <section className="rounded-xl border bg-card">
        <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between p-6 text-left">
          <span className="flex items-center gap-3">
            <ClipboardList className="h-5 w-5 text-accent" />
            <span className="text-xl font-bold">{editingId ? `Editando avaliação de ${dateLabel(date)}` : "Avaliação física"}</span>
          </span>
          <ChevronDown className={`h-5 w-5 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>

        {open && (
          <div className="space-y-6 border-t p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label>Data</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
              <div><Label>Peso (kg)</Label><Input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />{hint(prev?.weight_kg, weight, "kg")}</div>
            </div>
            <p className="-mt-3 text-xs text-muted-foreground">{prev ? `Comparando com a avaliação anterior de ${dateLabel(prev.assessed_on)}` : "Sem avaliação anterior a esta data para comparar"}</p>

            <div>
              <h3 className="mb-3 font-semibold">Medidas corporais (cm)</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                {CIRCUMFERENCES.map((c) => (
                  <div key={c.key}><Label className="text-xs">{c.label}</Label>
                    <Input inputMode="decimal" value={circ[c.key] ?? ""} onChange={(e) => setCirc({ ...circ, [c.key]: e.target.value })} />{hint((prev?.circumferences as Record<string, number> | undefined)?.[c.key], circ[c.key] ?? "", "cm")}</div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-3 font-semibold">Dobras cutâneas — Pollock 7 dobras (mm)</h3>
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {SKINFOLDS.map((s) => (
                  <div key={s.key}><Label className="text-xs">{s.label}</Label>
                    <Input inputMode="decimal" value={folds[s.key] ?? ""} onChange={(e) => setFolds({ ...folds, [s.key]: e.target.value })} />{hint((prev?.skinfolds as Record<string, number> | undefined)?.[s.key], folds[s.key] ?? "", "mm")}</div>
                ))}
              </div>
              <p className="mt-3 text-sm">
                % de gordura estimado: <span className="font-bold text-accent">{bf != null ? `${fmt(bf, 1)}%` : "—"}</span>
                {bf == null && <span className="ml-2 text-xs text-muted-foreground">(preencha as 7 dobras; requer idade e sexo no cadastro do paciente)</span>}
              </p>
            </div>

            <div><Label>Observações</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={save} disabled={saving}>{saving ? "Salvando..." : editingId ? "Salvar alterações" : "Salvar avaliação"}</Button>
              {editingId && <Button variant="outline" onClick={resetForm}>Cancelar edição</Button>}
            </div>
          </div>
        )}
      </section>

      {list.length >= 2 && (
        <section className="space-y-6 rounded-xl border bg-card p-6">
          <h2 className="text-xl font-bold">Evolução</h2>

          <div>
            <p className="mb-2 text-sm font-semibold">Peso (kg) × % de gordura</p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="date" fontSize={11} stroke="var(--muted-foreground)" />
                  <YAxis yAxisId="peso" fontSize={11} stroke="var(--muted-foreground)" domain={["auto", "auto"]} width={36} />
                  <YAxis yAxisId="gordura" orientation="right" fontSize={11} stroke="var(--muted-foreground)" domain={["auto", "auto"]} width={36} />
                  <Tooltip contentStyle={{ background: "var(--popover)", color: "var(--popover-foreground)", border: "1px solid var(--border)" }} labelStyle={{ color: "var(--popover-foreground)" }} />
                  <Line yAxisId="peso" type="monotone" dataKey="peso" name="Peso (kg)" stroke="var(--accent)" strokeWidth={2} connectNulls dot />
                  <Line yAxisId="gordura" type="monotone" dataKey="gordura" name="% de gordura" stroke="var(--primary)" strokeWidth={2} strokeDasharray="5 3" connectNulls dot />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold">Comparativo entre avaliações</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Item</th>
                    {asc.map((a) => (
                      <th key={a.id} className="py-2 pr-3 font-medium">{dateLabel(a.assessed_on)}</th>
                    ))}
                    <th className="py-2 font-medium">Diferença</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { label: "Peso (kg)", unit: "kg", get: (a: (typeof list)[number]) => a.weight_kg },
                    { label: "% de gordura", unit: "%", get: (a: (typeof list)[number]) => a.body_fat_pct },
                    ...CIRCUMFERENCES.map((c) => ({
                      label: `${c.label} (cm)`,
                      unit: "cm",
                      get: (a: (typeof list)[number]) => (a.circumferences as Record<string, number>)[c.key] ?? null,
                    })),
                  ].map((row) => {
                    const values = asc.map(row.get);
                    const first = values.find((v) => v != null);
                    const last = [...values].reverse().find((v) => v != null);
                    const diff = first != null && last != null ? last - first : null;
                    return (
                      <tr key={row.label} className="border-b last:border-0">
                        <td className="py-2 pr-3">{row.label}</td>
                        {values.map((v, i) => (
                          <td key={i} className="py-2 pr-3">{v != null ? fmt(v, 1) : "—"}</td>
                        ))}
                        <td className={`py-2 font-semibold ${deltaClass(diff)}`}>{fmtDelta(diff, row.unit)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {list.length >= 2 && <AssessmentCompare list={list} />}
      {isProfessional && list.length >= 2 && <AssessmentReport patient={patient} list={list} />}

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Avaliações realizadas</h2>
        {list.length === 0 && <p className="text-muted-foreground">Nenhuma avaliação registrada.</p>}
        <div className="flex flex-wrap gap-3">
          {list.map((a) => (
            <button key={a.id} onClick={() => setOpenId(openId === a.id ? "" : a.id)}
              className={`flex flex-col items-center gap-1 rounded-xl border p-3 text-xs transition-colors ${openId === a.id ? "border-accent bg-secondary" : "bg-card hover:border-accent"}`}>
              <ClipboardList className="h-6 w-6 text-accent" />
              {dateLabel(a.assessed_on)}
            </button>
          ))}
        </div>
        {(() => {
          const a = list.find((x) => x.id === openId);
          if (!a) return null;
          const c = a.circumferences as Record<string, number>;
          const s = a.skinfolds as Record<string, number>;
          return (
            <div className="space-y-2 rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between">
                <p className="font-semibold">Avaliação de {dateLabel(a.assessed_on)}</p>
                <div className="flex gap-1"><Button variant="ghost" size="icon" onClick={() => startEdit(a)} aria-label="Editar avaliação"><Pencil className="h-4 w-4" /></Button>
                <Button variant="ghost" size="icon" onClick={() => remove(a.id)} aria-label="Excluir avaliação"><Trash2 className="h-4 w-4" /></Button></div>
              </div>
              <p className="text-sm">{a.weight_kg ? `${a.weight_kg} kg` : "Peso —"} · {a.body_fat_pct != null ? `${a.body_fat_pct}% gordura` : "% gordura —"}</p>
              <p className="text-sm text-muted-foreground">{CIRCUMFERENCES.filter((x) => c[x.key]).map((x) => `${x.label} ${c[x.key]}`).join(" · ")}</p>
              <p className="text-sm text-muted-foreground">{SKINFOLDS.filter((x) => s[x.key]).map((x) => `${x.label} ${s[x.key]} mm`).join(" · ")}</p>
              {a.notes && <p className="text-sm italic text-muted-foreground">{a.notes}</p>}
              <p className="pt-2 text-sm font-semibold">Fotos de evolução</p>
              <AssessmentPhotos assessment={a} />
            </div>
          );
        })()}
      </section>
    </div>
  );
}
