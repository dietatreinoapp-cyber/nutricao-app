import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Camera, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fmt } from "@/lib/nutrition";
import { CIRCUMFERENCES, SKINFOLDS } from "@/lib/body-assessment";

const BUCKET = "assessment-photos";
export const ANGLES = [
  { key: "frente", label: "Frente" },
  { key: "costas", label: "Costas" },
  { key: "perfil_direito", label: "Perfil direito" },
  { key: "perfil_esquerdo", label: "Perfil esquerdo" },
] as const;

type A = { id: string; patient_id: string; assessed_on: string; weight_kg: number | null; body_fat_pct: number | null; circumferences: unknown; skinfolds: unknown; photos: string[] };

/** photos entries are stored as "angle|storage/path". */
const parse = (photos: string[]) => Object.fromEntries(photos.map((p) => { const [k, ...r] = p.split("|"); return r.length ? [k, r.join("|")] : ["frente", k]; }));

function useSigned(paths: string[]) {
  return useQuery({
    queryKey: ["photo-urls", ...paths],
    enabled: paths.length > 0,
    queryFn: async () => {
      const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600);
      return Object.fromEntries((data ?? []).map((d) => [d.path, d.signedUrl]));
    },
  });
}

export function AssessmentPhotos({ assessment, canEdit = true }: { assessment: A; canEdit?: boolean }) {
  const qc = useQueryClient();
  const map = parse(assessment.photos ?? []) as Record<string, string>;
  const { data: urls = {} } = useSigned(Object.values(map));
  const [busy, setBusy] = useState("");
  const save = async (next: Record<string, string>) => {
    const photos = Object.entries(next).map(([k, v]) => `${k}|${v}`);
    const { error } = await supabase.from("physical_assessments").update({ photos }).eq("id", assessment.id);
    if (error) throw error;
    qc.invalidateQueries({ queryKey: ["assessments"] });
  };
  const upload = async (angle: string, file: File) => {
    setBusy(angle);
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${assessment.patient_id}/${assessment.id}/${angle}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from(BUCKET).upload(path, file, { upsert: true });
      if (error) throw error;
      if (map[angle]) await supabase.storage.from(BUCKET).remove([map[angle]!]);
      await save({ ...map, [angle]: path });
      toast.success("Foto enviada");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(""); }
  };
  const remove = async (angle: string) => {
    if (!confirm("Remover esta foto?")) return;
    await supabase.storage.from(BUCKET).remove([map[angle]!]);
    const next = { ...map }; delete next[angle];
    await save(next);
  };
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {ANGLES.map((a) => {
        const url = map[a.key] ? urls[map[a.key]!] : undefined;
        return (
          <div key={a.key} className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">{a.label}</p>
            <div className="relative aspect-[3/4] overflow-hidden rounded-lg border bg-secondary">
              {url ? (
                <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={a.label} className="h-full w-full object-cover" /></a>
              ) : canEdit ? (
                <label className="flex h-full cursor-pointer flex-col items-center justify-center gap-1 text-xs text-muted-foreground">
                  <Camera className="h-6 w-6" />{busy === a.key ? "Enviando..." : "Adicionar"}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && upload(a.key, e.target.files[0])} />
                </label>
              ) : <div className="flex h-full items-center justify-center text-xs text-muted-foreground">Sem foto</div>}
              {url && canEdit && (
                <button type="button" aria-label="Remover foto" onClick={() => remove(a.key)} className="absolute right-1 top-1 rounded-full bg-background/80 p-1"><Trash2 className="h-3 w-3" /></button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Comparativo lado a lado entre duas avaliações escolhidas. */
export function AssessmentCompare({ list }: { list: A[] }) {
  const sorted = [...list].sort((a, b) => a.assessed_on.localeCompare(b.assessed_on));
  const [aId, setA] = useState(sorted[0]?.id ?? "");
  const [bId, setB] = useState(sorted.at(-1)?.id ?? "");
  const selA = sorted.find((x) => x.id === aId);
  const selB = sorted.find((x) => x.id === bId);
  // Sempre a mais antiga à esquerda e a mais recente à direita.
  const [a, b] = selA && selB && selA.assessed_on > selB.assessed_on ? [selB, selA] : [selA, selB];
  const oa = parse(a?.photos ?? []) as Record<string, string>;
  const ob = parse(b?.photos ?? []) as Record<string, string>;
  const { data: urls = {} } = useSigned([...Object.values(oa), ...Object.values(ob)]);
  const label = (d: string) => new Date(d + "T12:00").toLocaleDateString("pt-BR");
  const rows = [
    { label: "Peso (kg)", get: (x: A) => x.weight_kg },
    { label: "% de gordura", get: (x: A) => x.body_fat_pct },
    ...CIRCUMFERENCES.map((c) => ({ label: `${c.label} (cm)`, get: (x: A) => (x.circumferences as Record<string, number>)?.[c.key] ?? null })),
    ...SKINFOLDS.map((s) => ({ label: `${s.label} (mm)`, get: (x: A) => (x.skinfolds as Record<string, number>)?.[s.key] ?? null })),
  ];
  const sel = (v: string, on: (v: string) => void) => (
    <select className="rounded-md border bg-background px-2 py-1 text-sm" value={v} onChange={(e) => on(e.target.value)}>
      {sorted.map((x) => <option key={x.id} value={x.id}>{label(x.assessed_on)}</option>)}
    </select>
  );
  return (
    <section className="space-y-4 rounded-xl border bg-card p-6">
      <h2 className="text-xl font-bold">Comparação de avaliações</h2>
      <div className="flex flex-wrap items-center gap-2 text-sm">Avaliação A {sel(aId, setA)} vs Avaliação B {sel(bId, setB)}</div>
      {a && b && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead><tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Item</th><th className="py-2 pr-3 font-medium">A</th><th className="py-2 pr-3 font-medium">B</th><th className="py-2 pr-3 font-medium">Diferença</th><th className="py-2 font-medium">%</th>
              </tr></thead>
              <tbody>
                {rows.map((r) => {
                  const va = r.get(a), vb = r.get(b);
                  if (va == null && vb == null) return null;
                  const d = va != null && vb != null ? Number(vb) - Number(va) : null;
                  const pct = d != null && va ? (d / Number(va)) * 100 : null;
                  const cls = d == null || d === 0 ? "" : d > 0 ? "text-accent" : "text-primary";
                  return (
                    <tr key={r.label} className="border-b last:border-0">
                      <td className="py-2 pr-3">{r.label}</td>
                      <td className="py-2 pr-3">{va != null ? fmt(Number(va), 1) : "—"}</td>
                      <td className="py-2 pr-3">{vb != null ? fmt(Number(vb), 1) : "—"}</td>
                      <td className={`py-2 pr-3 font-semibold ${cls}`}>{d != null ? `${d > 0 ? "+" : ""}${fmt(d, 1)}` : "—"}</td>
                      <td className={`py-2 ${cls}`}>{pct != null ? `${pct > 0 ? "+" : ""}${fmt(pct, 1)}%` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {ANGLES.some((g) => oa[g.key] || ob[g.key]) && (
            <div className="space-y-3">
              {ANGLES.filter((g) => oa[g.key] || ob[g.key]).map((g) => (
                <div key={g.key}>
                  <p className="mb-1 text-xs font-medium text-muted-foreground">{g.label}</p>
                  <div className="grid grid-cols-2 gap-3">
                    {[oa[g.key], ob[g.key]].map((p, i) => (
                      <div key={i} className="aspect-[3/4] overflow-hidden rounded-lg border bg-secondary">
                        {p && urls[p] ? <img src={urls[p]} alt={`${g.label} ${i ? "B" : "A"}`} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-xs text-muted-foreground">Sem foto</div>}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
