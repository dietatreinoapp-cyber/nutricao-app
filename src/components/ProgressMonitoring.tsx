import { ConsultancyPlanning } from "@/components/ConsultancyPlanning";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bold, CheckSquare, ChevronDown, ChevronUp, Dumbbell, GripVertical, Highlighter, List, Maximize2, Pin, PinOff, Plus, Scale, Settings2, Tags, Underline, Utensils, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { addDays, daysBetween, todayISO } from "@/lib/patient-dashboard";
import { dietStatus } from "@/lib/diet-validity";
import { HEALTH_LABELS, healthStatus, trainingWeek, weekStart, weightChange, type Health } from "@/lib/monitoring";
import { TRAINING_DIARY_URL } from "@/lib/partner-apps";
import { cn } from "@/lib/utils";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const br = (d: string) => d.slice(5).split("-").reverse().join("/");
type Task = { id: string; text: string; done: boolean };
type Mon = { patient_id: string; pinned: boolean; sort_order: number; private_notes: string | null; training_cycle_start: string | null; training_cycle_weeks: number | null; training_weekly_target: number; tasks: Task[]; tags: string[] };
type Filter = "todos" | "pendencias" | "dieta" | "treino" | "alerta";

const COLORS: Record<string, { l: string; cls: string }> = {
  verde: { l: "Verde", cls: "bg-primary text-primary-foreground border-primary shadow-sm" },
  laranja: { l: "Laranja", cls: "bg-accent text-accent-foreground border-accent shadow-sm" },
  vermelho: { l: "Vermelho", cls: "bg-destructive text-destructive-foreground border-destructive shadow-sm" },
  grafite: { l: "Grafite", cls: "bg-foreground text-background border-foreground shadow-sm" },
};
type TagDef = { k: string; l: string; c: string };
const DEFAULT_TAGS: TagDef[] = [
  { k: "financeiro", l: "Financeiro", c: "verde" },
  { k: "ajuste", l: "Ajuste pendente", c: "laranja" },
  { k: "aviso", l: "Aviso importante", c: "vermelho" },
  { k: "exames", l: "Exames", c: "grafite" },
];
const TAG_STORE = "ccg-monitoring-tags";
function loadTags(): TagDef[] {
  try { const v = JSON.parse(localStorage.getItem(TAG_STORE) ?? "null"); if (Array.isArray(v) && v.length) return v; } catch { /* ignore */ }
  return DEFAULT_TAGS;
}
const REV = "rev:";
const DEFAULT_TASKS = ["Ajustar dieta", "Revisar cardios", "Responder check-in"];

const HEALTH_CLASS: Record<Health, string> = {
  verde: "bg-primary text-primary-foreground",
  amarelo: "bg-accent/20 text-foreground border border-accent",
  vermelho: "bg-destructive text-destructive-foreground",
};

function useMonitoringData() {
  const today = todayISO();
  const since = addDays(today, -30);
  return useQuery({
    queryKey: ["monitoring", today],
    queryFn: async () => {
      const dayAgo = new Date(Date.now() - 86400000).toISOString();
      const [p, m, w, meals, wk, d, ck, rm, rw, rj] = await Promise.all([
        supabase.from("patients").select("id, full_name, user_id, email, access_blocked").order("full_name"),
        db.from("patient_monitoring").select("*"),
        supabase.from("weight_logs").select("patient_id, logged_on, weight_kg").gte("logged_on", addDays(today, -120)).order("logged_on", { ascending: false }),
        supabase.from("daily_meal_logs").select("patient_id, log_date").gte("log_date", addDays(today, -7)),
        supabase.from("workout_logs").select("patient_id, log_date").gte("log_date", since),
        supabase.from("diets").select("patient_id, is_active, start_date, end_date"),
        supabase.from("weekly_checkins").select("patient_id, created_at").gte("created_at", new Date(Date.now() - 3 * 86400000).toISOString()),
        supabase.from("daily_meal_logs").select("patient_id").gte("updated_at", dayAgo),
        supabase.from("weight_logs").select("patient_id").gte("created_at", dayAgo),
        supabase.from("daily_journal").select("patient_id").gte("updated_at", dayAgo),
      ]);
      for (const r of [p, m, w, meals, wk, d, ck, rm, rw, rj]) if (r.error) throw r.error;
      const recent = new Set([...(rm.data ?? []), ...(rw.data ?? []), ...(rj.data ?? [])].map((x) => x.patient_id));
      const checkins = new Set((ck.data ?? []).map((x) => x.patient_id));
      return { patients: p.data!, mon: (m.data ?? []) as Mon[], weights: w.data!, meals: meals.data!, workouts: wk.data!, diets: d.data!, recent, checkins };
    },
  });
}

export function ProgressMonitoring() {
  const qc = useQueryClient();
  const { data, isLoading } = useMonitoringData();
  const [filter, setFilter] = useState<Filter>("todos");
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [handleId, setHandleId] = useState<string | null>(null);
  const [hideInactive, setHideInactive] = useState(true);
  const [showReviewed, setShowReviewed] = useState(true);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const toggleExp = (id: string) => setExpanded((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const [tagDefs, setTagDefs] = useState<TagDef[]>(DEFAULT_TAGS);
  useEffect(() => { setTagDefs(loadTags()); }, []);
  const saveTagDefs = (t: TagDef[]) => { setTagDefs(t); localStorage.setItem(TAG_STORE, JSON.stringify(t)); };
  const today = todayISO();
  const monday = weekStart(today);

  const cards = useMemo(() => {
    if (!data) return [];
    return data.patients.map((p) => {
      const mon = data.mon.find((m) => m.patient_id === p.id);
      const logs = data.weights.filter((w) => w.patient_id === p.id).map((w) => ({ logged_on: w.logged_on, weight_kg: Number(w.weight_kg) }));
      const wc = weightChange(logs);
      const dietDays7 = new Set(data.meals.filter((x) => x.patient_id === p.id).map((x) => x.log_date)).size;
      const pw = data.workouts.filter((x) => x.patient_id === p.id);
      const workouts7 = new Set(pw.filter((x) => x.log_date > addDays(today, -7)).map((x) => x.log_date)).size;
      const weekWorkouts = new Set(pw.filter((x) => x.log_date >= monday).map((x) => x.log_date)).size;
      const target = mon?.training_weekly_target ?? 5;
      const daysSinceWeight = wc ? daysBetween(wc.last, today) : null;
      const health = healthStatus({ dietDays7, workouts7, workoutTarget: target, daysSinceWeight });
      const pd = data.diets.filter((x) => x.patient_id === p.id);
      const current = pd.find((x) => dietStatus(x) === "ativo");
      const needsDiet = !current || (current.end_date != null && daysBetween(today, current.end_date) <= 7);
      const tw = trainingWeek(mon?.training_cycle_start, mon?.training_cycle_weeks, today);
      const needsTraining = !!tw && tw.remaining <= 1;
      const spark = logs.slice(0, 10).reverse().map((l) => l.weight_kg);
      const openTasks = (mon?.tasks ?? []).filter((t) => !t.done).length;
      const newCheckin = data.checkins.has(p.id);
      const pending = openTasks > 0 || newCheckin || needsDiet;
      const reviewed = (mon?.tags ?? []).includes(REV + monday);
      const inactive = !!p.access_blocked || !current;
      return { p, mon, wc, reviewed, inactive, dietDays7, weekWorkouts, target, health, needsDiet, needsTraining, tw, daysSinceWeight, spark, openTasks, newCheckin, pending, active24h: data.recent.has(p.id) };
    }).sort((a, b) => Number(!!b.mon?.pinned) - Number(!!a.mon?.pinned) || (a.mon?.sort_order ?? 9999) - (b.mon?.sort_order ?? 9999) || a.p.full_name.localeCompare(b.p.full_name));
  }, [data, today, monday]);

  const q = search.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const base = cards.filter((c) => !hideInactive || !c.inactive).filter((c) => !q || c.p.full_name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(q));
  const reviewedCards = base.filter((c) => c.reviewed);
  const visible = base.filter((c) => !c.reviewed).filter((c) => filter === "todos" || (filter === "pendencias" && c.pending) || (filter === "dieta" && c.needsDiet) || (filter === "treino" && c.needsTraining) || (filter === "alerta" && (c.health === "vermelho" || c.daysSinceWeight == null || c.daysSinceWeight > 8)));

  const save = async (patientId: string, patch: Partial<Mon>) => {
    const { error } = await db.from("patient_monitoring").upsert({ patient_id: patientId, ...patch, updated_at: new Date().toISOString() });
    if (error) { toast.error(error.message); return false; }
    qc.invalidateQueries({ queryKey: ["monitoring"] });
    return true;
  };

  const toggleReviewed = (c: (typeof cards)[number]) => {
    const tags = (c.mon?.tags ?? []).filter((t) => !t.startsWith(REV));
    return save(c.p.id, { tags: c.reviewed ? tags : [...tags, REV + monday] });
  };
  const move = (id: string, dir: -1 | 1) => {
    const i = visible.findIndex((c) => c.p.id === id), t = visible[i + dir];
    if (t) { setDragId(id); void dropAs(id, t.p.id); }
  };
  const drop = (targetId: string) => dragId && dropAs(dragId, targetId);
  const dropAs = async (dragId: string, targetId: string) => {
    setOverId(null); setHandleId(null);
    if (dragId === targetId) { setDragId(null); return; }
    const all = cards.map((c) => c.p.id);
    const after = all.indexOf(dragId) < all.indexOf(targetId);
    const ids = all.filter((id) => id !== dragId);
    ids.splice(ids.indexOf(targetId) + (after ? 1 : 0), 0, dragId);
    setDragId(null);
    const { error } = await db.from("patient_monitoring").upsert(ids.map((id, i) => {
      const m = cards.find((c) => c.p.id === id)?.mon;
      return { patient_id: id, sort_order: i, pinned: m?.pinned ?? false };
    }));
    if (error) toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["monitoring"] });
  };

  const renderCard = (c: (typeof cards)[number]) => (
          <div key={c.p.id} draggable={handleId === c.p.id} onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; setDragId(c.p.id); }} onDragEnd={() => { setDragId(null); setOverId(null); setHandleId(null); }}
            onDragOver={(e) => { e.preventDefault(); if (dragId) setOverId(c.p.id); }} onDrop={(e) => { e.preventDefault(); void drop(c.p.id); }}
            onClick={(e) => { if (!(e.target as HTMLElement).closest("button,a,input,label,textarea,[role=button],[contenteditable]")) toggleExp(c.p.id); }}
            className={cn("flex cursor-pointer flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm transition", !expanded.has(c.p.id) && "gap-2 p-3", c.mon?.pinned && "border-accent", (c.mon?.tags ?? []).some((t) => tagDefs.find((d) => d.k === t)?.c === "vermelho") && "border-2 border-destructive", dragId === c.p.id && "opacity-50", overId === c.p.id && dragId !== c.p.id && "ring-2 ring-primary", c.reviewed && "opacity-70")}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span role="button" tabIndex={0} aria-label="Arrastar para reordenar" className="flex cursor-grab touch-none flex-col items-center text-muted-foreground active:cursor-grabbing" onMouseDown={() => setHandleId(c.p.id)} onMouseUp={() => setHandleId(null)}>
                  <GripVertical className="h-5 w-5" />
                </span>
                <span className="flex flex-col sm:hidden">
                  <button type="button" aria-label="Mover para cima" onClick={() => move(c.p.id, -1)}><ChevronUp className="h-3.5 w-3.5" /></button>
                  <button type="button" aria-label="Mover para baixo" onClick={() => move(c.p.id, 1)}><ChevronDown className="h-3.5 w-3.5" /></button>
                </span>
                <h3 className="font-semibold leading-tight"><Link to="/profissional/perfil/avaliacao" search={{ patientId: c.p.id }} title="Abrir Perfil do Aluno" onClick={(e) => e.stopPropagation()} className="underline-offset-4 decoration-primary/60 transition-colors hover:text-primary hover:underline focus-visible:underline">{c.p.full_name}</Link></h3>
                {c.active24h && <span className="relative flex h-2.5 w-2.5" title="Registrou dados nas últimas 24 horas"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary" /></span>}
              </div>
              <div className="flex items-center gap-1">
                <label className={cn("flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium", c.reviewed ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground")}>
                  <Checkbox checked={c.reviewed} onCheckedChange={() => toggleReviewed(c)} aria-label="Semana revisada" className="h-3.5 w-3.5" />{c.reviewed ? "Revisado" : "Revisar"}
                </label>
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", HEALTH_CLASS[c.health])}>{HEALTH_LABELS[c.health]}</span>
                <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={c.mon?.pinned ? "Desafixar" : "Fixar"} onClick={() => save(c.p.id, { pinned: !c.mon?.pinned })}>
                  {c.mon?.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className={cn("rounded-full border px-2 py-0.5", c.wc?.delta == null && "text-muted-foreground")}><Scale className="mr-1 inline h-3 w-3" />{c.wc?.delta != null ? `${c.wc.delta > 0 ? "+" : ""}${c.wc.delta.toFixed(1).replace(".", ",")} kg` : c.wc ? "1 pesagem" : "Sem peso"}</span>
              <span className={cn("rounded-full border px-2 py-0.5", c.newCheckin ? "border-accent text-accent" : "text-muted-foreground")}>FB {c.newCheckin ? "enviado" : "pendente"}</span>
              {c.needsDiet && <span className="rounded-full border border-destructive px-2 py-0.5 text-destructive">Dieta</span>}
              {c.needsTraining && <span className="rounded-full border border-destructive px-2 py-0.5 text-destructive">Treino</span>}
              {c.openTasks > 0 && <span className="rounded-full border px-2 py-0.5">{c.openTasks} tarefa(s)</span>}
              {(c.mon?.tags ?? []).map((t) => tagDefs.find((d) => d.k === t)).filter(Boolean).map((t) => <span key={t!.k} className={cn("rounded-full border px-2 py-0.5 font-bold uppercase", COLORS[t!.c]?.cls)}>{t!.l}</span>)}
              <ChevronDown className={cn("ml-auto h-4 w-4 text-muted-foreground transition-transform", expanded.has(c.p.id) && "rotate-180")} />
            </div>
            {expanded.has(c.p.id) && <>
            <div className="space-y-1.5 text-sm">
              <p className="flex items-center gap-2"><Scale className="h-4 w-4 text-muted-foreground" />
                {c.wc ? <>
                  {c.wc.delta != null && <span className="font-semibold">{c.wc.delta > 0 ? "+" : ""}{c.wc.delta.toFixed(1).replace(".", ",")} kg</span>}
                  <span className="text-muted-foreground">Último registro: {br(c.wc.last)}</span>
                </> : <span className="text-muted-foreground">Sem pesagem</span>}
                <Sparkline values={c.spark} />
              </p>
              <p className="flex items-center gap-2"><Dumbbell className="h-4 w-4 text-muted-foreground" />
                <span><b>{c.weekWorkouts}/{c.target}</b> treinos na semana</span>
                {c.tw && <span className={cn("text-xs", c.tw.remaining <= 1 ? "text-destructive" : "text-muted-foreground")}>· {c.tw.expired ? "Ficha vencida" : `Semana ${c.tw.current}/${c.tw.total} (faltam ${c.tw.remaining})`}</span>}
              </p>
              <p className="flex items-center gap-2"><Utensils className="h-4 w-4 text-muted-foreground" />
                {c.dietDays7 >= 4 ? <span>Preenchendo regularmente ({c.dietDays7}/7 dias)</span> : c.dietDays7 > 0 ? <span>Preenchimento irregular ({c.dietDays7}/7 dias)</span> : <span className="text-destructive">Sem registros recentes</span>}
              </p>
              <div className="flex flex-wrap gap-1">
                {c.needsDiet && <Badge variant="outline">Atualizar dieta</Badge>}
                {c.needsTraining && <Badge variant="outline">Atualizar treino</Badge>}
                {c.newCheckin && <Badge variant="outline" className="border-accent text-accent">Check-in recente</Badge>}
                {c.active24h && <Badge variant="outline" className="border-primary text-primary">Ativo nas últimas 24h</Badge>}
              </div>
            </div>
            <TagsRow patientId={c.p.id} tags={c.mon?.tags ?? []} defs={tagDefs} onSave={save} />
            <NotesField patientId={c.p.id} name={c.p.full_name} initial={c.mon?.private_notes ?? ""} onSave={save} />
            <div className="mt-auto flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline"><Link to="/profissional/calculo" search={{ patientId: c.p.id, step: 3 }}>Enviar ajuste de dieta</Link></Button>
              <Button asChild size="sm" variant="outline"><a href={`${TRAINING_DIARY_URL}/?${new URLSearchParams({ alunoId: c.p.id, ...(c.p.email ? { email: c.p.email } : {}) })}`} target="_blank" rel="noreferrer">Ver fichas / treinos</a></Button>
              <CycleDialog c={c} onSave={save} />
              <PlanningDialog patientId={c.p.id} name={c.p.full_name} />
            </div>
            </>}
          </div>
  );

  if (isLoading) return <p className="text-muted-foreground">Carregando…</p>;
  const filters: { k: Filter; l: string }[] = [
    { k: "todos", l: "Todos" }, { k: "pendencias", l: `Foco da semana (${base.filter((c) => c.pending && !c.reviewed).length})` }, { k: "dieta", l: "Necessita atualizar dieta" }, { k: "treino", l: "Necessita atualizar treino" }, { k: "alerta", l: "Pacientes em alerta (inativos / sem peso)" },
  ];

  return (
    <div className="space-y-4">
      <CoachPlanner monday={monday} />
      {reviewedCards.length > 0 && (
        <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-3">
          <button type="button" className="flex items-center gap-1 text-sm font-semibold" onClick={() => setShowReviewed((v) => !v)}>
            {showReviewed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />} Revisados nesta semana ({reviewedCards.length})
          </button>
          {showReviewed && <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-4">{reviewedCards.map(renderCard)}</div>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar paciente pelo nome" className="h-9 max-w-xs" />
        <label className="flex items-center gap-2 text-sm"><Switch checked={hideInactive} onCheckedChange={setHideInactive} />Ocultar inativos e bloqueados</label>
        <TagManager defs={tagDefs} onSave={saveTagDefs} />
      </div>
      <div className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <Button key={f.k} size="sm" variant={filter === f.k ? "default" : "outline"} onClick={() => setFilter(f.k)}>{f.l}</Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Toque no card para expandir. Arraste pela alça (⋮⋮) para reordenar. Marque “Revisar” quando concluir a semana do paciente. Use o alfinete para fixar no topo.</p>
      {visible.length === 0 && <p className="text-muted-foreground">Nenhum paciente neste filtro.</p>}
      <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map(renderCard)}
      </div>
    </div>
  );
}

const sanitize = (h: string) => h.replace(/<(script|style|iframe)[^>]*>[\s\S]*?<\/\1>/gi, "").replace(/\son\w+="[^"]*"/gi, "").replace(/javascript:/gi, "");
const toHtml = (v: string) => (/<[a-z][\s\S]*>/i.test(v) ? sanitize(v) : v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>"));
const toText = (v: string) => v.replace(/<br\s*\/?>|<\/(p|div|li)>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").trim();

function NotesField({ patientId, name, initial, onSave }: { patientId: string; name: string; initial: string; onSave: (id: string, p: Partial<Mon>) => Promise<boolean> }) {
  const [v, setV] = useState(initial);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"" | "salvando" | "salvo">("");
  const first = useRef(true);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setState("salvando");
    const t = setTimeout(async () => { if (await onSave(patientId, { private_notes: v })) setState("salvo"); }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);
  const cmd = (c: string, arg?: string) => { ref.current?.focus(); document.execCommand(c, false, arg); setV(ref.current?.innerHTML ?? ""); };
  const preview = toText(v);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)} className="group flex w-full items-start gap-2 rounded-md border bg-muted/30 p-2 text-left text-sm hover:bg-muted/60">
        <span className={cn("line-clamp-3 flex-1 whitespace-pre-line", !preview && "text-muted-foreground")}>{preview || "Observações privadas (toque para abrir o editor)"}</span>
        <Maximize2 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
      </button>
      <p className="h-4 text-[11px] text-muted-foreground">{state === "salvando" ? "Salvando…" : state === "salvo" ? "Salvo" : ""}</p>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex h-[85vh] max-w-3xl flex-col">
          <DialogHeader><DialogTitle>Anotações · {name}</DialogTitle></DialogHeader>
          <div className="flex flex-wrap gap-1 border-b pb-2">
            <Button size="sm" variant="outline" aria-label="Negrito" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("bold")}><Bold className="h-4 w-4" /></Button>
            <Button size="sm" variant="outline" aria-label="Sublinhado" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("underline")}><Underline className="h-4 w-4" /></Button>
            <Button size="sm" variant="outline" aria-label="Marca-texto" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("hiliteColor", "#F2583055")}><Highlighter className="h-4 w-4" /></Button>
            <Button size="sm" variant="outline" aria-label="Lista" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("insertUnorderedList")}><List className="h-4 w-4" /></Button>
            <Button size="sm" variant="outline" aria-label="Checkbox" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd("insertHTML", "<div>☐&nbsp;</div>")}><CheckSquare className="h-4 w-4" /></Button>
            <span className="ml-auto self-center text-xs text-muted-foreground">{state === "salvando" ? "Salvando…" : state === "salvo" ? "Salvo" : "Salvamento automático"}</span>
          </div>
          <div ref={(el) => { ref.current = el; if (el && !el.dataset["init"]) { el.innerHTML = toHtml(v); el.dataset["init"] = "1"; } }}
            contentEditable suppressContentEditableWarning
            className="flex-1 overflow-y-auto rounded-md border p-3 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-ring [&_ul]:list-disc [&_ul]:pl-5"
            onInput={(e) => setV((e.target as HTMLDivElement).innerHTML)}
            onClick={(e) => {
              const el = e.target as HTMLElement; const t = el.textContent ?? "";
              if (/^[☐☑]/.test(t) && el !== ref.current) { el.innerHTML = el.innerHTML.replace(/^[☐☑]/, t.startsWith("☐") ? "☑" : "☐"); setV(ref.current?.innerHTML ?? ""); }
            }} />
          <p className="text-[11px] text-muted-foreground">Clique em ☐ para marcar como feito.</p>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PlanningDialog({ patientId, name }: { patientId: string; name: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild><Button size="sm" variant="outline">Planejamento</Button></DialogTrigger>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>Planejamento · {name}</DialogTitle></DialogHeader>
        <ConsultancyPlanning patientId={patientId} focusCurrent />
      </DialogContent>
    </Dialog>
  );
}

function CycleDialog({ c, onSave }: { c: { p: { id: string }; mon?: Mon | undefined; target: number }; onSave: (id: string, p: Partial<Mon>) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(c.mon?.training_cycle_start ?? "");
  const [weeks, setWeeks] = useState(c.mon?.training_cycle_weeks?.toString() ?? "");
  const [target, setTarget] = useState(c.target.toString());
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="ghost" aria-label="Configurar ciclo de treino"><Settings2 className="h-4 w-4" /></Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Ciclo de treino</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div><Label>Início da ficha</Label><Input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></div>
          <div><Label>Duração (semanas)</Label><Input inputMode="numeric" value={weeks} onChange={(e) => setWeeks(e.target.value)} /></div>
          <div><Label>Treinos por semana (meta)</Label><Input inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} /></div>
          <Button onClick={async () => {
            if (await onSave(c.p.id, { training_cycle_start: start || null, training_cycle_weeks: weeks ? Number(weeks) : null, training_weekly_target: Number(target) || 5 })) setOpen(false);
          }}>Salvar</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const w = 72, h = 20;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - 2 - ((v - min) / span) * (h - 4)}`).join(" ");
  const down = (values[values.length - 1] ?? 0) <= (values[0] ?? 0);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="ml-auto shrink-0" aria-label="Tendência de peso">
      <polyline points={pts} fill="none" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={down ? "stroke-primary" : "stroke-accent"} />
    </svg>
  );
}

function TagsRow({ patientId, tags, defs, onSave }: { patientId: string; tags: string[]; defs: TagDef[]; onSave: (id: string, p: Partial<Mon>) => Promise<boolean> }) {
  const toggle = (k: string) => onSave(patientId, { tags: tags.includes(k) ? tags.filter((t) => t !== k) : [...tags, k] });
  return (
    <div className="flex flex-wrap gap-1">
      {defs.map((t) => {
        const on = tags.includes(t.k);
        return (
          <button key={t.k} type="button" onClick={() => toggle(t.k)} aria-pressed={on}
            className={cn("rounded-full border px-2 py-0.5 text-[11px] transition", on ? cn("border-2 px-2.5 text-xs font-bold uppercase tracking-wide", COLORS[t.c]?.cls) : "border-dashed text-muted-foreground opacity-60 hover:opacity-100")}>
            {t.l}
          </button>
        );
      })}
    </div>
  );
}

function TagManager({ defs, onSave }: { defs: TagDef[]; onSave: (t: TagDef[]) => void }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(defs);
  useEffect(() => { if (open) setList(defs); }, [open, defs]);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><Tags className="mr-1 h-4 w-4" />Etiquetas</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Editar etiquetas</DialogTitle></DialogHeader>
        <div className="space-y-2">
          {list.map((t, i) => (
            <div key={t.k} className="flex items-center gap-2">
              <Input value={t.l} onChange={(e) => setList(list.map((x, j) => j === i ? { ...x, l: e.target.value } : x))} className="h-8" />
              <select value={t.c} onChange={(e) => setList(list.map((x, j) => j === i ? { ...x, c: e.target.value } : x))} className="h-8 rounded-md border bg-background px-2 text-sm">
                {Object.entries(COLORS).map(([k, c]) => <option key={k} value={k}>{c.l}</option>)}
              </select>
              <span className={cn("rounded-full border-2 px-2 py-0.5 text-[10px] font-bold uppercase", COLORS[t.c]?.cls)}>{t.l || "…"}</span>
              <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Excluir etiqueta" onClick={() => setList(list.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>
            </div>
          ))}
          <Button size="sm" variant="ghost" onClick={() => setList([...list, { k: "t" + Date.now().toString(36), l: "Nova etiqueta", c: "verde" }])}><Plus className="mr-1 h-4 w-4" />Nova etiqueta</Button>
          <Button className="w-full" onClick={() => { onSave(list.filter((t) => t.l.trim())); setOpen(false); }}>Salvar etiquetas</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TaskList({ patientId, tasks, onSave }: { patientId: string; tasks: Task[]; onSave: (id: string, p: Partial<Mon>) => Promise<boolean> }) {
  const [text, setText] = useState("");
  const set = (next: Task[]) => onSave(patientId, { tasks: next });
  const add = (t: string) => { const v = t.trim(); if (!v) return; set([...tasks, { id: crypto.randomUUID(), text: v, done: false }]); setText(""); };
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tarefas da semana</p>
      {tasks.map((t) => (
        <div key={t.id} className="group flex items-center gap-2 text-sm">
          <Checkbox checked={t.done} onCheckedChange={(v) => set(tasks.map((x) => x.id === t.id ? { ...x, done: !!v } : x))} aria-label={t.text} />
          <span className={cn("flex-1", t.done && "text-muted-foreground line-through")}>{t.text}</span>
          <button type="button" aria-label="Remover tarefa" className="text-muted-foreground opacity-0 group-hover:opacity-100" onClick={() => set(tasks.filter((x) => x.id !== t.id))}><X className="h-3.5 w-3.5" /></button>
        </div>
      ))}
      {tasks.length === 0 && (
        <div className="flex flex-wrap gap-1">
          {DEFAULT_TASKS.map((d) => <button key={d} type="button" onClick={() => add(d)} className="rounded-full border border-dashed px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground">+ {d}</button>)}
        </div>
      )}
      <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); add(text); }}>
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nova tarefa" className="h-8 text-sm" />
        <Button type="submit" size="sm" variant="ghost" className="h-8" aria-label="Adicionar tarefa"><Plus className="h-4 w-4" /></Button>
      </form>
    </div>
  );
}

type PlanItem = { id: string; text: string; done: boolean };
type PlanWeek = { notes: string; items: PlanItem[] };
const PLAN_STORE = "ccg-coach-planner";

function CoachPlanner({ monday }: { monday: string }) {
  const [tab, setTab] = useState<"atual" | "futuro">("atual");
  const [all, setAll] = useState<Record<string, PlanWeek>>({});
  const [text, setText] = useState("");
  useEffect(() => { try { setAll(JSON.parse(localStorage.getItem(PLAN_STORE) ?? "{}")); } catch { /* ignore */ } }, []);
  const key = tab === "atual" ? monday : addDays(monday, 7);
  const week = all[key] ?? { notes: "", items: [] };
  const put = (w: PlanWeek) => { const n = { ...all, [key]: w }; setAll(n); localStorage.setItem(PLAN_STORE, JSON.stringify(n)); };
  const add = () => { const v = text.trim(); if (!v) return; put({ ...week, items: [...week.items, { id: crypto.randomUUID(), text: v, done: false }] }); setText(""); };
  const done = week.items.filter((i) => i.done).length;
  return (
    <div className="space-y-3 rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg font-bold">Planejamento da semana</h3>
        <div className="flex gap-1">
          <Button size="sm" variant={tab === "atual" ? "default" : "outline"} onClick={() => setTab("atual")}>Semana atual ({br(monday)})</Button>
          <Button size="sm" variant={tab === "futuro" ? "default" : "outline"} onClick={() => setTab("futuro")}>Planejamento futuro ({br(addDays(monday, 7))})</Button>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Textarea value={week.notes} onChange={(e) => put({ ...week, notes: e.target.value })} placeholder="Notas e metas da semana" className="min-h-28 text-sm" />
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Checklist ({done}/{week.items.length})</p>
          {week.items.map((t) => (
            <div key={t.id} className="group flex items-center gap-2 text-sm">
              <Checkbox checked={t.done} onCheckedChange={(v) => put({ ...week, items: week.items.map((x) => x.id === t.id ? { ...x, done: !!v } : x) })} aria-label={t.text} />
              <span className={cn("flex-1", t.done && "text-muted-foreground line-through")}>{t.text}</span>
              <button type="button" aria-label="Remover" className="text-muted-foreground opacity-0 group-hover:opacity-100" onClick={() => put({ ...week, items: week.items.filter((x) => x.id !== t.id) })}><X className="h-3.5 w-3.5" /></button>
            </div>
          ))}
          <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); add(); }}>
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nova tarefa da consultoria" className="h-8 text-sm" />
            <Button type="submit" size="sm" variant="ghost" className="h-8" aria-label="Adicionar"><Plus className="h-4 w-4" /></Button>
          </form>
        </div>
      </div>
    </div>
  );
}
