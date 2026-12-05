import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { FileDown, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fmt } from "@/lib/nutrition";
import { CIRCUMFERENCES } from "@/lib/body-assessment";
import { composition, daysBetween, deltaTone, orderPair, type ReportAssessment } from "@/lib/assessment-report";
import { ANGLES } from "@/components/AssessmentExtras";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import logo from "@/assets/logo-full.png.asset.json";

type Patient = { id: string; full_name: string; age: number | null; sex: string | null; height_cm: number | null };
const BUCKET = "assessment-photos";
const d = (s: string) => new Date(s + "T12:00").toLocaleDateString("pt-BR");
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const photoMap = (p: string[]) => Object.fromEntries((p ?? []).map((x) => { const [k, ...r] = x.split("|"); return r.length ? [k, r.join("|")] : ["frente", k]; })) as Record<string, string>;
const num = (v: unknown) => (v == null || v === "" ? null : Number(v));

async function buildAndOpen(patient: Patient, A: ReportAssessment, B: ReportAssessment, opinion: string) {
  const win = window.open("", "_blank");
  if (!win) { toast.error("Permita pop-ups para gerar o PDF."); return; }
  win.document.write("<p style='font-family:sans-serif;padding:24px'>Gerando relatório…</p>");
  const [a, b] = orderPair(A, B);
  const pa = photoMap(a.photos), pb = photoMap(b.photos);
  const paths = [...Object.values(pa), ...Object.values(pb)];
  let urls: Record<string, string> = {};
  if (paths.length) {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600);
    urls = Object.fromEntries((data ?? []).map((x) => [x.path, x.signedUrl]));
  }
  const ca = composition(a), cb = composition(b);
  const circ = (x: ReportAssessment, k: string) => num((x.circumferences as Record<string, number>)?.[k]);
  const delta = (va: number | null, vb: number | null) => (va != null && vb != null ? vb - va : null);
  const sign = (v: number | null, u: string) => (v == null ? "—" : `${v > 0 ? "+" : ""}${fmt(v, 1)} ${u}`);
  const waistKey = circ(a, "abdominal") != null || circ(b, "abdominal") != null ? "abdominal" : null;
  const cards = [
    { t: "Massa gorda", v: delta(ca.fat, cb.fat), u: "kg", good: false },
    { t: "Massa magra", v: delta(ca.lean, cb.lean), u: "kg", good: true },
    { t: "% de gordura", v: delta(num(a.body_fat_pct), num(b.body_fat_pct)), u: "pp", good: false },
    ...(waistKey ? [{ t: "Circ. abdominal", v: delta(circ(a, waistKey), circ(b, waistKey)), u: "cm", good: false }] : [{ t: "Peso corporal", v: delta(num(a.weight_kg), num(b.weight_kg)), u: "kg", good: false }]),
  ];
  const rows: { l: string; va: number | null; vb: number | null; u: string; good?: boolean }[] = [
    { l: "Peso corporal", va: num(a.weight_kg), vb: num(b.weight_kg), u: "kg" },
    { l: "% de gordura", va: num(a.body_fat_pct), vb: num(b.body_fat_pct), u: "%" },
    { l: "Massa gorda", va: ca.fat, vb: cb.fat, u: "kg" },
    { l: "Massa magra", va: ca.lean, vb: cb.lean, u: "kg", good: true },
    ...CIRCUMFERENCES.filter((c) => c.key !== "altura").map((c) => ({ l: c.label, va: circ(a, c.key), vb: circ(b, c.key), u: "cm", good: c.key.startsWith("braco") || c.key.startsWith("coxa") || c.key.startsWith("pant") })),
  ].filter((r) => r.va != null || r.vb != null);
  const tone = (v: number | null, g?: boolean) => deltaTone(v, g);
  const arrow = (v: number | null) => (v == null || Math.abs(v) < 0.05 ? "•" : v > 0 ? "▲" : "▼");
  const angles = ANGLES.filter((g) => pa[g.key] || pb[g.key]);
  const photo = (p: string | undefined, x: ReportAssessment) => `<figure>${p && urls[p] ? `<img src="${urls[p]}"/>` : `<div class="nophoto">Sem foto</div>`}<figcaption>${d(x.assessed_on)} · ${x.weight_kg != null ? fmt(Number(x.weight_kg), 1) + " kg" : "—"}</figcaption></figure>`;
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório de evolução - ${esc(patient.full_name)}</title>
<style>
@page{size:A4;margin:14mm}*{box-sizing:border-box}body{font-family:"Work Sans",Arial,sans-serif;color:#191919;margin:0;font-size:12px}
h1,h2{font-family:Geom,"Work Sans",Arial,sans-serif;color:#1D473B;margin:0}h2{font-size:15px;margin:22px 0 10px;border-bottom:2px solid #F25830;padding-bottom:4px}
header{display:flex;justify-content:space-between;align-items:center;background:#1D473B;color:#F5F1E8;padding:16px 20px;border-radius:10px}header img{height:34px;filter:brightness(0) invert(1)}header .m{text-align:right;line-height:1.5}
.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.card{background:#F5F1E8;border-radius:10px;padding:12px;text-align:center}.card .t{font-size:11px;color:#4e5e59}.card .v{font-size:20px;font-weight:700;margin-top:4px}
.good{color:#1D473B}.bad{color:#F25830}.neutral{color:#4e5e59}
table{width:100%;border-collapse:collapse}th,td{padding:6px 8px;border-bottom:1px solid #e3ddd0;text-align:right}th:first-child,td:first-child{text-align:left}th{background:#F5F1E8;font-size:11px}
.comp{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px}.bar{display:flex;height:22px;border-radius:6px;overflow:hidden;font-size:10px;color:#fff}.bar div{display:flex;align-items:center;justify-content:center}
.photos{display:grid;grid-template-columns:1fr 1fr;gap:12px;page-break-inside:avoid;margin-bottom:12px}figure{margin:0}figure img,.nophoto{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:8px;background:#F5F1E8;display:flex;align-items:center;justify-content:center;color:#4e5e59}figcaption{text-align:center;font-size:11px;margin-top:4px}
.opinion{background:#F5F1E8;border-left:4px solid #F25830;padding:14px 16px;border-radius:8px;white-space:pre-wrap;line-height:1.6}
.angle{font-weight:600;margin:6px 0}
</style></head><body>
<header><div><img src="${new URL(logo.url, window.location.origin).href}" alt="Caio Correa Goulart"/><div style="margin-top:6px;font-size:13px">Relatório Comparativo de Evolução</div></div>
<div class="m"><strong>${esc(patient.full_name)}</strong><br/>${patient.age ? patient.age + " anos · " : ""}${patient.height_cm ? fmt(Number(patient.height_cm), 0) + " cm" : ""}<br/>${d(a.assessed_on)} → ${d(b.assessed_on)} · ${daysBetween(a.assessed_on, b.assessed_on)} dias</div></header>
<h2>Destaques da evolução</h2><div class="cards">${cards.map((c) => `<div class="card"><div class="t">${c.t}</div><div class="v ${tone(c.v, c.good)}">${arrow(c.v)} ${sign(c.v, c.u)}</div></div>`).join("")}</div>
${ca.fat != null && cb.fat != null ? `<h2>Decomposição corporal</h2><div class="comp">${[[a, ca], [b, cb]].map(([x, c]) => { const X = x as ReportAssessment, C = c as { fat: number; lean: number }; const fp = (C.fat / (C.fat + C.lean)) * 100; return `<div><div style="margin-bottom:4px">${d(X.assessed_on)} · ${fmt(Number(X.weight_kg), 1)} kg</div><div class="bar"><div style="width:${fp}%;background:#F25830">Gorda ${fmt(C.fat, 1)} kg</div><div style="width:${100 - fp}%;background:#1D473B">Magra ${fmt(C.lean, 1)} kg</div></div></div>`; }).join("")}</div>` : ""}
<h2>Comparativo numérico</h2><table><thead><tr><th>Medida</th><th>Avaliação 1 (${d(a.assessed_on)})</th><th>Avaliação 2 (${d(b.assessed_on)})</th><th>Diferença (Δ)</th></tr></thead><tbody>
${rows.map((r) => { const v = delta(r.va, r.vb); return `<tr><td>${esc(r.l)}</td><td>${r.va != null ? fmt(r.va, 1) + " " + r.u : "—"}</td><td>${r.vb != null ? fmt(r.vb, 1) + " " + r.u : "—"}</td><td class="${tone(v, r.good)}"><strong>${arrow(v)} ${sign(v, r.u)}</strong></td></tr>`; }).join("")}</tbody></table>
${angles.length ? `<h2>Comparativo fotográfico</h2>${angles.map((g) => `<div class="angle">${g.label}</div><div class="photos">${photo(pa[g.key], a)}${photo(pb[g.key], b)}</div>`).join("")}` : ""}
<h2>Parecer técnico & próximos passos</h2><div class="opinion">${esc(opinion || "—")}</div>
<script>const imgs=[...document.images];Promise.all(imgs.map(i=>i.complete?1:new Promise(r=>{i.onload=i.onerror=r}))).then(()=>setTimeout(()=>window.print(),300));</script>
</body></html>`;
  win.document.open(); win.document.write(html); win.document.close();
}

/** Exclusivo do treinador: escolhe duas avaliações, escreve o parecer e gera o PDF. */
export function AssessmentReport({ patient, list }: { patient: Patient; list: ReportAssessment[] }) {
  const qc = useQueryClient();
  const sorted = [...list].sort((x, y) => x.assessed_on.localeCompare(y.assessed_on));
  const [aId, setA] = useState(sorted[0]?.id ?? "");
  const [bId, setB] = useState(sorted.at(-1)?.id ?? "");
  const [opinion, setOpinion] = useState("");
  const [busy, setBusy] = useState(false);
  const { data: reports = [] } = useQuery({
    queryKey: ["assessment-reports", patient.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("assessment_reports").select("*").eq("patient_id", patient.id).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const byId = (id: string) => list.find((x) => x.id === id);
  async function generate() {
    const A = byId(aId), B = byId(bId);
    if (!A || !B || aId === bId) { toast.error("Escolha duas avaliações diferentes."); return; }
    setBusy(true);
    try {
      const { error } = await supabase.from("assessment_reports").insert({ patient_id: patient.id, assessment_a: aId, assessment_b: bId, opinion });
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["assessment-reports", patient.id] });
      await buildAndOpen(patient, A, B, opinion);
      toast.success("Relatório salvo no histórico. Use “Salvar como PDF” na janela de impressão.");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!confirm("Apagar este relatório do histórico?")) return;
    const { error } = await supabase.from("assessment_reports").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["assessment-reports", patient.id] });
  }
  const sel = (v: string, on: (v: string) => void) => (
    <select className="rounded-md border bg-background px-2 py-1 text-sm" value={v} onChange={(e) => on(e.target.value)}>
      {sorted.map((x) => <option key={x.id} value={x.id}>{d(x.assessed_on)}</option>)}
    </select>
  );
  return (
    <section className="space-y-4 rounded-xl border bg-card p-6">
      <div>
        <h2 className="text-xl font-bold">Relatório comparativo em PDF</h2>
        <p className="text-sm text-muted-foreground">Visível só para você. Escolha duas avaliações e escreva seu parecer antes de gerar.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">Avaliação 1 {sel(aId, setA)} vs Avaliação 2 {sel(bId, setB)}</div>
      <div className="space-y-1">
        <Label htmlFor="report-opinion">Parecer técnico & próximos passos</Label>
        <Textarea id="report-opinion" rows={5} value={opinion} onChange={(e) => setOpinion(e.target.value)} placeholder="Ex.: Ótima recomposição corporal no período. Próxima fase: ..." />
      </div>
      <Button onClick={generate} disabled={busy}><FileDown className="mr-2 h-4 w-4" />{busy ? "Gerando..." : "Gerar e baixar PDF"}</Button>
      {reports.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Relatórios gerados</h3>
          {reports.map((r) => {
            const A = byId(r.assessment_a), B = byId(r.assessment_b);
            return (
              <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                <div>
                  <p className="font-medium">{A && B ? `${d(orderPair(A, B)[0].assessed_on)} → ${d(orderPair(A, B)[1].assessed_on)}` : "Avaliação removida"}</p>
                  <p className="text-xs text-muted-foreground">Gerado em {new Date(r.created_at).toLocaleString("pt-BR")}</p>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" variant="outline" disabled={!A || !B} onClick={() => A && B && buildAndOpen(patient, A, B, r.opinion)}><FileDown className="mr-1 h-4 w-4" />Baixar</Button>
                  <Button size="sm" variant="ghost" aria-label="Apagar relatório" onClick={() => remove(r.id)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
