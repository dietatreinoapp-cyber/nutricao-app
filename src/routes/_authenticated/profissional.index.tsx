import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useEffect, useMemo, useState } from "react";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Bell, ChevronDown, Copy, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ACTIVITY_LEVELS, ageFrom, fmt } from "@/lib/nutrition";
import { dietStatus } from "@/lib/diet-validity";
import {
  ACCESS_LABELS, CYCLE_LABELS, PAYMENT_LABELS, SERVICE_LABELS,
  accessStatus, listPriority, feedbackPending, messageTemplate, nextDeadline, paymentStatus, todayISO,
  type AccessStatus, type BillingCycle, type PaymentStatus, type ServiceType,
} from "@/lib/patient-dashboard";
import { ConsultancyMetrics } from "@/components/ConsultancyMetrics";
import { ProgressMonitoring } from "@/components/ProgressMonitoring";
import { LeadsBoard } from "@/components/LeadsBoard";
import { AppFeedbackInbox } from "@/components/AppFeedbackInbox";
import { ChargesAlert, ChurnDialog, chargesQuery } from "@/components/BillingWidgets";
import { hasPendingCharge, validatePatientReference } from "@/lib/billing";

export const Route = createFileRoute("/_authenticated/profissional/")({
  head: () => ({ meta: [{ title: "Dashboard de pacientes — Caio Correa" }, { name: "description", content: "Gerencie seus pacientes, feedbacks, pagamentos e métricas da consultoria." }, { property: "og:title", content: "Dashboard de pacientes — Caio Correa" }, { property: "og:description", content: "Gerencie seus pacientes, feedbacks, pagamentos e métricas da consultoria." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Dashboard,
});

export async function professionalId() {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Sua sessão expirou. Entre novamente.");
  return data.user.id;
}

export const patientsQuery = {
  queryKey: ["patients"],
  queryFn: async () => {
    const userId = await professionalId();
    const { data, error } = await supabase.from("patients").select("*").eq("professional_id", userId).order("full_name");
    if (error) throw error;
    return data;
  },
};

export const dietsStatusQuery = {
  queryKey: ["diets-status"],
  queryFn: async () => {
    const userId = await professionalId();
    const { data, error } = await supabase.from("diets").select("patient_id, is_active, start_date, end_date, created_at").eq("professional_id", userId);
    if (error) throw error;
    return data;
  },
};

export const remindersQuery = {
  queryKey: ["patient-reminders"],
  queryFn: async () => {
    const { data, error } = await supabase.from("patient_reminders").select("*").order("show_on");
    if (error) throw error;
    return data;
  },
};

const latestWeightsQuery = {
  queryKey: ["latest-weights"],
  queryFn: async () => {
    const { data, error } = await supabase.from("weight_logs").select("patient_id, weight_kg, logged_on").order("logged_on", { ascending: false }).limit(1000);
    if (error) throw error;
    const map = new Map<string, number>();
    for (const w of data) if (!map.has(w.patient_id)) map.set(w.patient_id, Number(w.weight_kg));
    return map;
  },
};

type Patient = Awaited<ReturnType<typeof patientsQuery.queryFn>>[number];
type Diet = Awaited<ReturnType<typeof dietsStatusQuery.queryFn>>[number];
type Reminder = Awaited<ReturnType<typeof remindersQuery.queryFn>>[number];

type Form = {
  whatsapp: string;
  full_name: string;
  email: string;
  sex: string;
  birth_date: string;
  age: string;
  weight_kg: string;
  height_cm: string;
  body_fat_pct: string;
  activity_level: string;
  goal: string;
  comorbidities: string;
  service_type: string;
  billing_cycle: string;
  plan_price: string;
  feedback_15d_date: string;
  feedback_30d_date: string;
};

const EMPTY: Form = { whatsapp: "", full_name: "", email: "", sex: "", birth_date: "", age: "", weight_kg: "", height_cm: "", body_fat_pct: "", activity_level: "moderado", goal: "", comorbidities: "", service_type: "dieta", billing_cycle: "mensal", plan_price: "", feedback_15d_date: "", feedback_30d_date: "" };
const str = (v: string | number | null | undefined) => (v === null || v === undefined ? "" : String(v));
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const br = (iso?: string | null) => (iso ? iso.split("-").reverse().join("/") : "—");

function currentPlan(diets: Diet[], patientId: string) {
  const mine = diets.filter((d) => d.patient_id === patientId);
  return mine.find((d) => dietStatus(d) === "ativo") ?? mine.find((d) => dietStatus(d) === "agendado") ?? null;
}

const DOT: Record<AccessStatus, string> = { ativo: "bg-primary", pendente: "bg-accent", inativo: "bg-destructive" };
const PAY_VARIANT: Record<PaymentStatus, "default" | "secondary" | "destructive"> = { em_dia: "default", a_vencer: "secondary", em_atraso: "destructive" };

function Dashboard() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-accent">Profissional</p>
          <h1 className="text-3xl font-bold">Dashboard de pacientes</h1>
        </div>
      </div>
      <Tabs defaultValue="lista">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="lista">Lista de Pacientes</TabsTrigger>
          <TabsTrigger value="monitoramento">Monitoramento de Progresso</TabsTrigger>
          <TabsTrigger value="metricas">Métricas & Gestão da Consultoria</TabsTrigger>
          <TabsTrigger value="leads">Possíveis pacientes</TabsTrigger>
        </TabsList>
        <TabsContent value="lista" className="mt-6"><PatientList /></TabsContent>
        <TabsContent value="monitoramento" className="mt-6"><ProgressMonitoring /></TabsContent>
        <TabsContent value="metricas" className="mt-6"><ConsultancyMetrics /></TabsContent>
        <TabsContent value="leads" className="mt-6"><LeadsBoard /></TabsContent>
      </Tabs>
    </div>
  );
}

function PatientList() {
  const { data: patients = [] } = useQuery(patientsQuery);
  const { data: diets = [] } = useQuery(dietsStatusQuery);
  const { data: reminders = [] } = useQuery(remindersQuery);
  const { data: weights } = useQuery(latestWeightsQuery);
  const { data: charges = [] } = useQuery(chargesQuery);
  const [q, setQ] = useState("");
  const [fAccess, setFAccess] = useState("todos");
  const [fService, setFService] = useState("todos");
  const [fFeedback, setFFeedback] = useState("todos");
  const [fPay, setFPay] = useState("todos");
  const [open, setOpen] = useState<string | null>(null);
  const today = todayISO();

  const rows = useMemo(() => patients.map((p) => {
    const plan = currentPlan(diets, p.id);
    const access = accessStatus(!!p.user_id, !!plan && dietStatus(plan) === "ativo");
    const pay = paymentStatus(p.payment_due_date, today);
    const deadline = nextDeadline({ feedback_15d_date: p.feedback_15d_date, feedback_30d_date: p.feedback_30d_date, plan_end: plan?.end_date ?? null }, today);
    const blocked = !!p.access_blocked;
    const lastEnd = diets.filter((d) => d.patient_id === p.id && d.end_date).map((d) => d.end_date!).sort().pop() ?? null;
    const rank = listPriority({ blocked, access, pay, feedback_15d_date: p.feedback_15d_date, feedback_30d_date: p.feedback_30d_date }, today);
    return { p, plan, access, pay, deadline, blocked, rank, expired: !plan && !!lastEnd && lastEnd < today };
  }).sort((a, b) => a.rank.tier - b.rank.tier || a.rank.days - b.rank.days || a.p.full_name.localeCompare(b.p.full_name, "pt-BR")), [patients, diets, today]);

  const filtered = rows.filter(({ p, access, pay }) => {
    const s = q.trim().toLowerCase();
    if (s && !p.full_name.toLowerCase().includes(s) && !(p.email ?? "").toLowerCase().includes(s)) return false;
    if (fAccess !== "todos" && access !== fAccess) return false;
    if (fService !== "todos" && p.service_type !== fService) return false;
    if (fFeedback === "fb15" && !feedbackPending(p.feedback_15d_date, today)) return false;
    if (fFeedback === "fb30" && !feedbackPending(p.feedback_30d_date, today)) return false;
    if (fPay !== "todos" && pay !== fPay) return false;
    return true;
  });

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast.success("Mensagem copiada"); } catch { toast.error("Não foi possível copiar."); }
  };

  const filter = (value: string, set: (v: string) => void, label: string, opts: [string, string][]) => (
    <Select value={value} onValueChange={set}>
      <SelectTrigger className="w-full sm:w-48" aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent>{opts.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
    </Select>
  );

  return (
    <div className="space-y-4">
      <ChargesAlert patients={patients} />
      <AppFeedbackInbox />
      <ExpiredPrompt rows={rows.filter((r) => r.expired && !r.blocked && !!r.p.user_id).map((r) => r.p)} />
      <div className="flex flex-wrap items-center gap-2">
        <PatientDialog trigger={<Button><Plus /> Incluir novo paciente</Button>} />
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Buscar por nome ou e-mail" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        {filter(fAccess, setFAccess, "Status de acesso", [["todos", "Acesso: Todos"], ["ativo", "Ativos"], ["pendente", "Acesso pendente"], ["inativo", "Inativos"]])}
        {filter(fService, setFService, "Tipo de pacote", [["todos", "Pacote: Todos"], ["dieta_treino", "Dieta + Treino"], ["dieta", "Apenas Dieta"], ["treino", "Apenas Treino"]])}
        {filter(fFeedback, setFFeedback, "Ciclo de feedback", [["todos", "Feedback: Todos"], ["fb15", "Feedback 15d pendente/hoje"], ["fb30", "Feedback 30d pendente/hoje"]])}
        {filter(fPay, setFPay, "Situação financeira", [["todos", "Financeiro: Todos"], ["em_dia", "Em dia"], ["a_vencer", "Vencendo em 7 dias"], ["em_atraso", "Em atraso"]])}
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Paciente</TableHead><TableHead>Serviço</TableHead><TableHead>Plano</TableHead>
              <TableHead>Pagamento</TableHead><TableHead>Próximo prazo</TableHead><TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">Nenhum paciente encontrado.</TableCell></TableRow>
            )}
            {filtered.map(({ p, plan, access, pay, deadline, blocked }) => {
              const age = ageFrom(p.birth_date) ?? p.age;
              const isOpen = open === p.id;
              return (
                <Fragment key={p.id}>
                  <TableRow className="cursor-pointer" onClick={() => setOpen(isOpen ? null : p.id)}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted font-semibold">
                          {p.full_name.charAt(0).toUpperCase()}
                          <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card ${DOT[access]}`} title={ACCESS_LABELS[access]} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 font-medium">{p.full_name}{blocked && <Badge variant="destructive">Bloqueado</Badge>}
                            {hasPendingCharge(charges.filter((c) => c.patient_id === p.id), today) && <Badge variant="outline" className="border-accent text-accent">Cobrança pendente</Badge>}
                            {(p.churn_reasons ?? []).map((t) => <Badge key={t} variant="secondary">{t}</Badge>)}</div>
                          <div className="text-xs text-muted-foreground">{p.email ?? "sem e-mail"}{age ? ` · ${age} anos` : ""}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell><Badge variant="outline">{SERVICE_LABELS[p.service_type as ServiceType] ?? p.service_type}</Badge></TableCell>
                    <TableCell className="text-sm">{CYCLE_LABELS[p.billing_cycle as BillingCycle] ?? p.billing_cycle}<div className="text-xs text-muted-foreground">{p.plan_price ? brl(Number(p.plan_price)) : "—"}</div></TableCell>
                    <TableCell><Badge variant={PAY_VARIANT[pay]}>{PAYMENT_LABELS[pay]}</Badge></TableCell>
                    <TableCell className={`text-sm font-medium ${deadline?.days === 0 ? "text-destructive" : ""}`}>{deadline?.label ?? "—"}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1">
                        <AccessSwitch patient={p} />
                        <Button variant="ghost" size="icon" aria-label="Copiar mensagem" title="Copiar mensagem" onClick={() => copy(messageTemplate(p.full_name, deadline, pay))}><Copy className="h-4 w-4" /></Button>
                        <ReminderDialog patient={p} trigger={<Button variant="ghost" size="icon" aria-label="Enviar lembrete interno" title="Enviar lembrete interno"><Bell className="h-4 w-4" /></Button>} />
                        <PatientDialog patient={p} trigger={<Button variant="ghost" size="icon" aria-label={`Editar ${p.full_name}`}><Pencil className="h-4 w-4" /></Button>} />
                        <DeletePatient patient={p} />
                        <Button variant="ghost" size="icon" aria-label="Detalhes" onClick={() => setOpen(isOpen ? null : p.id)}><ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`} /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                  {isOpen && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={6} className="bg-muted/30">
                        <PatientDetails patient={p} plan={plan} reminders={reminders.filter((r) => r.patient_id === p.id)} currentWeight={weights?.get(p.id)} />
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function AccessSwitch({ patient: p }: { patient: Patient }) {
  const qc = useQueryClient();
  const blocked = !!p.access_blocked;
  const [askChurn, setAskChurn] = useState(false);
  async function toggle(v: boolean) {
    const { error } = await supabase.from("patients").update({ access_blocked: !v }).eq("id", p.id);
    if (error) { toast.error(error.message); return; }
    toast.success(v ? `Acesso de ${p.full_name} liberado` : `Acesso de ${p.full_name} bloqueado`);
    qc.invalidateQueries({ queryKey: ["patients"] });
    if (!v) setAskChurn(true);
  }
  return (
    <span className="flex items-center gap-1 pr-1" title={blocked ? "Acesso bloqueado" : "Acesso liberado"}>
      <Switch checked={!blocked} onCheckedChange={toggle} aria-label={blocked ? `Liberar acesso de ${p.full_name}` : `Bloquear acesso de ${p.full_name}`} />
      <ChurnDialog patient={p} open={askChurn} onDone={() => setAskChurn(false)} />
    </span>
  );
}

function ExpiredPrompt({ rows }: { rows: Patient[] }) {
  const qc = useQueryClient();
  const key = `ccg-expired-prompt-${todayISO()}`;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ids = rows.map((r) => r.id).join(",");
  useEffect(() => {
    if (rows.length && sessionStorage.getItem(key) !== ids) setOpen(true);
  }, [ids, key, rows.length]);
  const close = () => { sessionStorage.setItem(key, ids); setOpen(false); };
  async function lockAll() {
    setBusy(true);
    const { error } = await supabase.from("patients").update({ access_blocked: true }).in("id", rows.map((r) => r.id));
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Acesso travado");
    qc.invalidateQueries({ queryKey: ["patients"] });
    close();
  }
  return (
    <AlertDialog open={open} onOpenChange={(v) => !v && close()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Planos vencidos</AlertDialogTitle>
          <AlertDialogDescription>O plano destes pacientes venceu. Deseja travar o acesso deles ao app?</AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="list-disc pl-5 text-sm">{rows.map((r) => <li key={r.id}>{r.full_name}</li>)}</ul>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={close}>Agora não</AlertDialogCancel>
          <Button variant="destructive" disabled={busy} onClick={lockAll}>Travar acesso</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function PatientDetails({ patient: p, plan, reminders, currentWeight }: { patient: Patient; plan: Diet | null; reminders: Reminder[]; currentWeight?: number | undefined }) {
  const qc = useQueryClient();
  async function setDate(field: "feedback_15d_date" | "feedback_30d_date", value: string) {
    const { error } = await supabase.from("patients").update(field === "feedback_15d_date" ? { feedback_15d_date: value || null } : { feedback_30d_date: value || null }).eq("id", p.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Data atualizada");
    qc.invalidateQueries({ queryKey: ["patients"] });
  }
  async function updateReminder(id: string, show_on: string) {
    const { error } = await supabase.from("patient_reminders").update({ show_on }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["patient-reminders"] });
  }
  async function removeReminder(id: string) {
    const { error } = await supabase.from("patient_reminders").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["patient-reminders"] });
  }
  const start = p.weight_kg ? Number(p.weight_kg) : null;
  const diff = start != null && currentWeight != null ? currentWeight - start : null;
  return (
    <div className="grid gap-6 py-2 md:grid-cols-3">
      <div className="space-y-2">
        <h4 className="text-sm font-semibold">Cronograma do ciclo atual</h4>
        <p className="text-sm">Início do plano: <span className="font-medium">{br(plan?.start_date)}</span></p>
        <div className="flex items-center gap-2 text-sm"><span className="w-24">Feedback 15d</span><Input type="date" className="h-8 w-40" defaultValue={p.feedback_15d_date ?? ""} onBlur={(e) => e.target.value !== (p.feedback_15d_date ?? "") && setDate("feedback_15d_date", e.target.value)} /></div>
        <div className="flex items-center gap-2 text-sm"><span className="w-24">Feedback 30d</span><Input type="date" className="h-8 w-40" defaultValue={p.feedback_30d_date ?? ""} onBlur={(e) => e.target.value !== (p.feedback_30d_date ?? "") && setDate("feedback_30d_date", e.target.value)} /></div>
        <p className="text-sm">Término do plano: <span className="font-medium">{br(plan?.end_date)}</span></p>
      </div>
      <div className="space-y-2">
        <h4 className="text-sm font-semibold">Lembretes agendados</h4>
        {reminders.length === 0 && <p className="text-sm text-muted-foreground">Nenhum lembrete.</p>}
        {reminders.map((r) => (
          <div key={r.id} className="rounded-lg border bg-card p-2 text-sm">
            <p className="line-clamp-2">{r.message}</p>
            <div className="mt-1 flex items-center gap-2">
              <Input type="date" className="h-7 w-36 text-xs" defaultValue={r.show_on} onBlur={(e) => e.target.value && e.target.value !== r.show_on && updateReminder(r.id, e.target.value)} />
              {r.repeat_days ? <span className="text-xs text-muted-foreground">a cada {r.repeat_days}d</span> : null}
              <Button variant="ghost" size="icon" className="ml-auto h-7 w-7" aria-label="Excluir lembrete" onClick={() => removeReminder(r.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
            </div>
          </div>
        ))}
      </div>
      <div className="space-y-1 text-sm">
        <h4 className="mb-2 font-semibold">Resumo físico</h4>
        <p>Peso de cadastro: <span className="font-medium">{start != null ? `${fmt(start, 1)} kg` : "—"}</span></p>
        <p>Peso atual: <span className="font-medium">{currentWeight != null ? `${fmt(currentWeight, 1)} kg` : "—"}</span>{diff != null && <span className={diff <= 0 ? "text-primary" : "text-accent"}> ({diff > 0 ? "+" : ""}{fmt(diff, 1)} kg)</span>}</p>
        <p>Altura: <span className="font-medium">{p.height_cm ? `${fmt(p.height_cm)} cm` : "—"}</span></p>
        <p>% de gordura: <span className="font-medium">{p.body_fat_pct ? `${fmt(p.body_fat_pct, 1)}%` : "—"}</span></p>
        <p>Atividade: <span className="font-medium">{ACTIVITY_LEVELS.find((a) => a.value === p.activity_level)?.label ?? "—"}</span></p>
      </div>
    </div>
  );
}

const TEMPLATES: [string, string][] = [
  ["Feedback", "Olá! Lembrete: está chegando o dia do seu feedback. Envie peso, fotos e como foi sua semana. 📋"],
  ["Cobrança", "Olá! Seu plano está próximo do vencimento. Fale comigo para renovar e seguirmos juntos. 🚀"],
  ["Dica", "Dica da semana: beba água ao longo do dia e capriche nas fibras. 💧🥦"],
];

function ReminderDialog({ patient, trigger }: { patient: Patient; trigger: React.ReactNode }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [showOn, setShowOn] = useState(todayISO());
  const [recurring, setRecurring] = useState(false);
  const [every, setEvery] = useState("15");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim()) return;
    const { error } = await supabase.from("patient_reminders").insert({ patient_id: patient.id, message: message.trim(), show_on: showOn, repeat_days: recurring ? Number(every) || null : null });
    if (error) { toast.error(error.message); return; }
    toast.success("Lembrete agendado");
    qc.invalidateQueries({ queryKey: ["patient-reminders"] });
    setOpen(false); setMessage("");
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Lembrete para {patient.full_name}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {TEMPLATES.map(([l, t]) => <Button key={l} type="button" variant="outline" size="sm" onClick={() => setMessage(t)}>{l}</Button>)}
          </div>
          <div className="space-y-1.5"><Label>Mensagem</Label><Textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} required /></div>
          <div className="space-y-1.5"><Label>Exibir em</Label><Input type="date" value={showOn} onChange={(e) => setShowOn(e.target.value)} required /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={recurring} onChange={(e) => setRecurring(e.target.checked)} /> Lembrete recorrente</label>
          {recurring && <div className="flex items-center gap-2 text-sm">A cada <Input type="number" min={1} className="h-8 w-20" value={every} onChange={(e) => setEvery(e.target.value)} /> dias</div>}
          <Button type="submit" className="w-full">Agendar</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PatientDialog({ patient, trigger }: { patient?: Patient; trigger: React.ReactNode }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<Form>(EMPTY);
  const num = (v: string) => (v === "" ? null : Number(v.replace(",", ".")));

  function onOpenChange(v: boolean) {
    setOpen(v);
    if (!v) return;
    setF(
      patient
        ? {
            whatsapp: patient.whatsapp ?? "",
            full_name: patient.full_name ?? "",
            email: patient.email ?? "",
            sex: patient.sex?.trim().toUpperCase().startsWith("F") ? "F" : patient.sex?.trim().toUpperCase().startsWith("M") ? "M" : "",
            birth_date: patient.birth_date ?? "",
            age: str(patient.age),
            weight_kg: str(patient.weight_kg),
            height_cm: str(patient.height_cm),
            body_fat_pct: str(patient.body_fat_pct),
            activity_level: patient.activity_level ?? "moderado",
            goal: patient.goal ?? "",
            comorbidities: patient.comorbidities ?? "",
            service_type: patient.service_type ?? "dieta",
            billing_cycle: patient.billing_cycle ?? "mensal",
            plan_price: str(patient.plan_price),
            feedback_15d_date: patient.feedback_15d_date ?? "",
            feedback_30d_date: patient.feedback_30d_date ?? "",
          }
        : EMPTY,
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const invalid = validatePatientReference(f);
    if (invalid) { toast.error(invalid); return; }
    const values = {
      whatsapp: f.whatsapp.replace(/[^\d+()\s-]/g, "").slice(0, 25) || null,
      full_name: f.full_name,
      email: f.email || null,
      sex: f.sex || null,
      birth_date: f.birth_date || null,
      age: f.birth_date ? ageFrom(f.birth_date) : num(f.age),
      weight_kg: num(f.weight_kg),
      height_cm: num(f.height_cm),
      body_fat_pct: num(f.body_fat_pct),
      service_type: f.service_type,
      billing_cycle: f.billing_cycle,
      plan_price: num(f.plan_price),
      feedback_15d_date: f.feedback_15d_date || null,
      feedback_30d_date: f.feedback_30d_date || null,
      activity_level: f.activity_level,
      goal: f.goal || null,
      comorbidities: f.comorbidities || null,
      can_register_recipes: true,
    };
    try {
      const res = patient
        ? await supabase.from("patients").update(values as never).eq("id", patient.id).select("id").single()
        : await supabase.from("patients").insert({ ...values, professional_id: await professionalId() } as never).select("id").single();
      if (res.error) { toast.error(res.error.message); return; }
      toast.success(patient ? "Paciente atualizado, sem alterar cobranças" : "Paciente cadastrado. Lance o plano na Central financeira.");
      qc.invalidateQueries({ queryKey: ["patients"] });
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar.");
    }
  }

  const field = (k: keyof Form, label: string, type = "text") => (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input type={type} step="any" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} required={["full_name", "plan_price"].includes(k)} />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{patient ? "Editar paciente" : "Cadastrar paciente"}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="grid grid-cols-2 gap-4">
          <div className="col-span-2">{field("full_name", "Nome completo")}</div>
          <div className="col-span-2">{field("email", "E-mail (para o paciente acessar o app)", "email")}</div>
          <div className="col-span-2">{field("whatsapp", "WhatsApp (com DDD)", "tel")}</div>
          <div className="col-span-2 space-y-1.5">
            <Label htmlFor="patient-sex">Sexo</Label>
            <Select value={f.sex || "unspecified"} onValueChange={(v) => setF({ ...f, sex: v === "unspecified" ? "" : v })}>
              <SelectTrigger id="patient-sex"><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="unspecified">Não informado</SelectItem>
                <SelectItem value="M">Masculino</SelectItem>
                <SelectItem value="F">Feminino</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {field("birth_date", "Data de nascimento", "date")}
          {f.birth_date ? (
            <div className="space-y-1.5"><Label>Idade</Label><p className="flex h-9 items-center text-sm font-medium">{ageFrom(f.birth_date) ?? "—"} anos (automática)</p></div>
          ) : field("age", "Idade", "number")}
          {field("weight_kg", "Peso (kg)", "number")}
          {field("height_cm", "Altura (cm)", "number")}
          {field("body_fat_pct", "BF (%)", "number")}
          <div className="col-span-2 space-y-1.5">
            <Label>Nível de atividade</Label>
            <Select value={f.activity_level} onValueChange={(v) => setF({ ...f, activity_level: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{ACTIVITY_LEVELS.map((a) => <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="col-span-2">{field("goal", "Objetivo")}</div>
          <div className="col-span-2">{field("comorbidities", "Comorbidade")}</div>
          <p className="col-span-2 border-t pt-3 text-sm font-semibold">Serviço e valor de referência</p>
          <p className="col-span-2 -mt-2 text-xs text-muted-foreground">Cobranças, datas, parcelas e renovações ficam em Métricas & Gestão da Consultoria.</p>
          <div className="space-y-1.5">
            <Label>Serviço contratado</Label>
            <Select value={f.service_type} onValueChange={(v) => setF({ ...f, service_type: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(SERVICE_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Recorrência</Label>
            <Select value={f.billing_cycle} onValueChange={(v) => setF({ ...f, billing_cycle: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(CYCLE_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {field("plan_price", "Valor de referência (R$) *", "number")}
          {field("feedback_15d_date", "Feedback 15 dias", "date")}
          {field("feedback_30d_date", "Feedback 30 dias", "date")}
          <p className="col-span-2 -mt-2 text-xs text-muted-foreground">As datas de feedback são preenchidas automaticamente ao definir a data de início da dieta e podem ser ajustadas aqui.</p>
          <Button type="submit" className="col-span-2" disabled={!!validatePatientReference(f) || !f.full_name.trim()}>Salvar</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeletePatient({ patient }: { patient: Patient }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    const { error } = await supabase.from("patients").delete().eq("id", patient.id);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Paciente excluído");
    qc.invalidateQueries({ queryKey: ["patients"] });
    setOpen(false);
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Excluir ${patient.full_name}`}><Trash2 className="h-4 w-4" /></Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir paciente</AlertDialogTitle>
          <AlertDialogDescription>
            O cadastro de <span className="font-medium">{patient.full_name}</span> e todos os planos alimentares dele serão removidos permanentemente. Esta ação não pode ser desfeita.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <Button variant="destructive" onClick={remove} disabled={busy}>{busy ? "Excluindo..." : "Excluir"}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
