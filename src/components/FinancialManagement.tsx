import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight, Goal, MessageCircle, Pencil, Plus, ReceiptText, RotateCcw, Trash2, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SERVICE_LABELS, addDays, todayISO, type ServiceType } from "@/lib/patient-dashboard";
import { CHARGE_LABELS, METHOD_LABELS, billedInMonth, buildInstallments, chargeMessage, openChargesTotal, receivedInMonth, revenueNext30Days, validatePlan, whatsappLink, type ChargeStatus, type PaymentMethod } from "@/lib/billing";
import type { Charge } from "@/components/BillingWidgets";

// The connected project predates generated types for these finance tables.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const br = (d?: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
const monthName = (month: string) => {
  const [y = 0, m = 1] = month.split("-").map(Number);
  const label = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
  return label.charAt(0).toUpperCase() + label.slice(1);
};
const shiftMonth = (month: string, delta: number) => {
  const [y = 0, m = 1] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
};

export type FinancePatient = {
  id: string;
  full_name: string;
  whatsapp?: string | null;
  service_type: string;
  billing_cycle: string;
  plan_price: number | string | null;
  plan_start_date: string | null;
  plan_end_date: string | null;
};

export type FinancialPlanRecord = {
  id: string;
  patient_id: string;
  name: string;
  service_type: string;
  start_date: string;
  end_date: string;
  total_amount: number | string;
  installments: number;
  payment_method: string;
  notes: string | null;
};

export const financialPlansQuery = {
  queryKey: ["patient-financial-plans"],
  queryFn: async (): Promise<FinancialPlanRecord[]> => {
    const { data, error } = await db.from("patient_financial_plans").select("*").order("start_date").limit(5000);
    if (error) throw error;
    return data ?? [];
  },
};

type Forecast = { id: string; patient_id: string; expected_month: string; amount: number | string; notes: string | null };

export function FinancialManagement({ patients, charges, plans, who, onWhoChange }: {
  patients: FinancePatient[];
  charges: Charge[];
  plans: FinancialPlanRecord[];
  who: string;
  onWhoChange: (value: string) => void;
}) {
  const qc = useQueryClient();
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [status, setStatus] = useState("todos");
  const [day, setDay] = useState<string | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [entryOpen, setEntryOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [forecastOpen, setForecastOpen] = useState(false);
  const [editing, setEditing] = useState<Charge | null>(null);
  const [deleting, setDeleting] = useState<Charge | null>(null);
  const [busy, setBusy] = useState(false);
  const today = todayISO();

  const { data: forecasts = [] } = useQuery({
    queryKey: ["renewal-forecasts"],
    queryFn: async (): Promise<Forecast[]> => {
      const { data, error } = await db.from("renewal_forecasts").select("*").order("expected_month").limit(5000);
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: settings } = useQuery({
    queryKey: ["consultancy-finance-settings"],
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Sessão expirada");
      const { data, error } = await db.from("consultancy_finance_settings").select("monthly_goal").eq("professional_id", auth.user.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const refresh = () => {
    for (const key of ["patient-charges", "patient-financial-plans", "renewal-forecasts", "consultancy-finance-settings", "patients", "consultancy-metrics"]) {
      qc.invalidateQueries({ queryKey: [key] });
    }
  };
  const byId = useMemo(() => new Map(patients.map((p) => [p.id, p])), [patients]);
  const scoped = useMemo(() => who === "todos" ? charges : charges.filter((c) => c.patient_id === who), [charges, who]);
  const scopedPlans = useMemo(() => who === "todos" ? plans : plans.filter((p) => p.patient_id === who), [plans, who]);
  const scopedForecasts = useMemo(() => who === "todos" ? forecasts : forecasts.filter((f) => f.patient_id === who), [forecasts, who]);
  const filtered = useMemo(() => scoped.filter((c) => status === "todos" || c.status === status), [scoped, status]);
  const monthCharges = filtered.filter((c) => c.due_date.slice(0, 7) === month);
  const listed = day ? monthCharges.filter((c) => c.due_date === day) : monthCharges;
  const billed = billedInMonth(filtered, month);
  const received = receivedInMonth(filtered, month);
  const futureBilled = filtered.filter((c) => c.due_date.slice(0, 7) > month && c.status !== "a_faturar").reduce((s, c) => s + Number(c.amount), 0);
  const futureForecasts = scopedForecasts.filter((f) => f.expected_month.slice(0, 7) >= month).reduce((s, f) => s + Number(f.amount), 0);
  const openTotal = openChargesTotal(filtered);
  const openCount = filtered.filter((c) => c.status === "a_faturar").length;
  const next30 = revenueNext30Days(filtered, today);
  const goal = Number(settings?.monthly_goal ?? 0);
  const goalProgress = goal > 0 ? Math.min(100, (billed / goal) * 100) : 0;

  const updateCharge = async (charge: Charge, values: Record<string, unknown>, message: string) => {
    const { error } = await db.from("patient_charges").update(values).eq("id", charge.id);
    if (error) { toast.error(error.message); return; }
    toast.success(message);
    refresh();
  };
  const removeCharge = async () => {
    if (!deleting) return;
    setBusy(true);
    const { error } = await db.from("patient_charges").delete().eq("id", deleting.id).eq("is_manual", true);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Lançamento retroativo excluído");
    setDeleting(null);
    refresh();
  };
  const removeForecast = async (id: string) => {
    const { error } = await db.from("renewal_forecasts").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.25em] text-accent">Central financeira</p>
          <h2 className="mt-1 font-display text-2xl font-bold">Pagamentos, planos e renovações</h2>
          <p className="text-sm text-muted-foreground">Cada ciclo é adicionado ao histórico; nenhuma renovação substitui a anterior.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setForecastOpen(true)}><TrendingUp /> Prever renovação</Button>
          <Button variant="outline" onClick={() => setEntryOpen(true)}><Plus /> Lançamento retroativo</Button>
          <Button onClick={() => setPlanOpen(true)}><Plus /> Novo plano / renovação</Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 rounded-xl border bg-card p-3">
        <Select value={who} onValueChange={(v) => { onWhoChange(v); setDay(null); }}>
          <SelectTrigger className="w-full sm:w-64" aria-label="Filtrar financeiro por paciente"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os pacientes</SelectItem>
            {[...patients].sort((a, b) => a.full_name.localeCompare(b.full_name, "pt-BR")).map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => { setStatus(v); setDay(null); }}>
          <SelectTrigger className="w-full sm:w-52" aria-label="Filtrar por status"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os status</SelectItem>
            {Object.entries(CHARGE_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={`Faturado em ${monthName(month)}`} value={brl(billed)} hint={`${brl(received)} recebido/faturado no caixa`} />
        <Kpi label="Já faturado para os próximos meses" value={brl(futureBilled)} hint="Somente parcelas futuras já contratadas" />
        <Kpi label="A faturar · possíveis renovações" value={brl(futureForecasts)} hint="Previsões separadas das vendas fechadas" action={<Button variant="link" className="h-auto p-0 text-xs" onClick={() => setForecastOpen(true)}>Gerenciar previsões</Button>} />
        <Kpi label="A receber" value={brl(openTotal)} hint={`${openCount} parcela${openCount === 1 ? "" : "s"} em aberto · ${brl(next30)} nos próximos 30 dias`} />
      </div>

      <section className="rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 font-semibold"><Goal className="h-5 w-5 text-primary" />Meta de faturamento · {monthName(month)}</p>
            <p className="mt-1 text-sm text-muted-foreground">{goal > 0 ? `${brl(billed)} atingidos de ${brl(goal)} · faltam ${brl(Math.max(0, goal - billed))}` : "Configure uma meta mensal para acompanhar o progresso."}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setGoalOpen(true)}>{goal > 0 ? "Editar meta" : "Configurar meta"}</Button>
        </div>
        {goal > 0 && <><Progress value={goalProgress} className="mt-4 h-3" /><p className="mt-2 text-right text-sm font-semibold text-primary">{Math.round((billed / goal) * 100)}% da meta</p></>}
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(360px,0.8fr)]">
        <section className="min-w-0 rounded-xl border bg-card p-4">
          <div className="mb-4 flex items-center justify-between gap-2">
            <Button variant="ghost" size="icon" aria-label="Mês anterior" onClick={() => { setMonth(shiftMonth(month, -1)); setDay(null); }}><ChevronLeft /></Button>
            <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><CalendarDays className="h-5 w-5 text-primary" />{monthName(month)}</h3>
            <Button variant="ghost" size="icon" aria-label="Próximo mês" onClick={() => { setMonth(shiftMonth(month, 1)); setDay(null); }}><ChevronRight /></Button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">{["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => <span key={d} className="py-1">{d}</span>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {calendarDays(month).map((date) => {
              if (!date) return <span key={crypto.randomUUID()} className="min-h-20 rounded-md bg-muted/20" />;
              const daily = monthCharges.filter((c) => c.due_date === date);
              const total = daily.reduce((s, c) => s + Number(c.amount), 0);
              const selected = day === date;
              return (
                <button key={date} type="button" onClick={() => setDay(selected ? null : date)} className={`min-w-0 rounded-md border p-1.5 text-left align-top transition-colors ${selected ? "border-accent bg-accent/10" : daily.length ? "border-primary/35 bg-primary/5 hover:bg-primary/10" : "border-transparent hover:bg-muted/50"}`} aria-label={`${br(date)}: ${daily.length} lançamentos`}>
                  <span className="text-xs font-medium">{Number(date.slice(8))}</span>
                  {daily.length > 0 && <span className="mt-1 block truncate text-[10px] font-semibold text-primary">{brl(total)}</span>}
                  {daily.slice(0, 2).map((c) => <span key={c.id} className="mt-0.5 block truncate text-[9px] text-muted-foreground">{byId.get(c.patient_id)?.full_name.split(" ")[0] ?? "Paciente"}</span>)}
                  {daily.length > 2 && <span className="text-[9px] text-muted-foreground">+{daily.length - 2}</span>}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Toque em um dia para filtrar a lista. As parcelas aparecem no mês de competência.</p>
        </section>

        <section className="min-w-0 rounded-xl border bg-card p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div><h3 className="font-display text-lg font-semibold">Lançamentos do mês</h3><p className="text-xs text-muted-foreground">{day ? br(day) : monthName(month)} · {listed.length} item{listed.length === 1 ? "" : "s"}</p></div>
            {day && <Button variant="ghost" size="sm" onClick={() => setDay(null)}>Ver mês</Button>}
          </div>
          <div className="max-h-[520px] space-y-2 overflow-y-auto pr-1">
            {listed.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Nenhum lançamento neste período.</p>}
            {[...listed].sort((a, b) => a.due_date.localeCompare(b.due_date)).map((charge) => {
              const patient = byId.get(charge.patient_id);
              const link = patient ? whatsappLink(patient.whatsapp, chargeMessage(patient.full_name, Number(charge.amount), charge.due_date)) : null;
              return (
                <article key={charge.id} className="rounded-lg border p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0"><p className="truncate font-semibold">{patient?.full_name ?? "Paciente"}</p><p className="text-xs text-muted-foreground">Competência {br(charge.due_date)}{charge.paid_on ? ` · pago em ${br(charge.paid_on)}` : ""}</p></div>
                    <Badge variant={charge.status === "a_faturar" ? "outline" : "default"}>{CHARGE_LABELS[charge.status as ChargeStatus] ?? charge.status}</Badge>
                  </div>
                  <p className="mt-2 font-medium">{brl(Number(charge.amount))} <span className="text-xs font-normal text-muted-foreground">· {charge.installment_number}/{charge.installments_total} · {METHOD_LABELS[charge.method as PaymentMethod] ?? charge.method}</span></p>
                  {charge.notes && <p className="mt-1 text-xs text-muted-foreground">{charge.notes}</p>}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {charge.status === "a_faturar" ? <Button size="sm" variant="outline" className="h-7" onClick={() => updateCharge(charge, { status: "recebido", paid_on: today }, "Pagamento confirmado")}>Marcar recebido</Button> : <Button size="sm" variant="ghost" className="h-7" onClick={() => updateCharge(charge, { status: "a_faturar", paid_on: null }, "Parcela reaberta")}><RotateCcw className="h-3.5 w-3.5" />Reabrir</Button>}
                    {link && charge.status === "a_faturar" && <Button size="sm" variant="ghost" className="h-7" asChild><a href={link} target="_blank" rel="noreferrer"><MessageCircle className="h-3.5 w-3.5" />WhatsApp</a></Button>}
                    {charge.is_manual && <><Button size="icon" variant="ghost" className="ml-auto h-7 w-7" aria-label="Editar lançamento retroativo" onClick={() => setEditing(charge)}><Pencil className="h-3.5 w-3.5" /></Button><Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Excluir lançamento retroativo" onClick={() => setDeleting(charge)}><Trash2 className="h-3.5 w-3.5" /></Button></>}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>

      {who !== "todos" && <PatientFinancialHistory patient={byId.get(who)} plans={scopedPlans} charges={scoped} />}

      {planOpen && <PlanDialog patients={patients} charges={charges} onClose={() => setPlanOpen(false)} onSaved={refresh} />}
      {entryOpen && <ChargeDialog patients={patients} onClose={() => setEntryOpen(false)} onSaved={refresh} />}
      {editing && <ChargeDialog patients={patients} charge={editing} onClose={() => setEditing(null)} onSaved={refresh} />}
      {goalOpen && <GoalDialog value={goal} onClose={() => setGoalOpen(false)} onSaved={refresh} />}
      {forecastOpen && <ForecastDialog patients={patients} forecasts={scopedForecasts} byId={byId} onClose={() => setForecastOpen(false)} onSaved={refresh} onDelete={removeForecast} />}
      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Excluir lançamento retroativo?</AlertDialogTitle><AlertDialogDescription>O valor de {deleting ? brl(Number(deleting.amount)) : ""} será removido do calendário, das métricas e do histórico. Esta ação não pode ser desfeita.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><Button variant="destructive" disabled={busy} onClick={removeCharge}>Excluir</Button></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Kpi({ label, value, hint, action }: { label: string; value: string; hint: string; action?: React.ReactNode }) {
  return <div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 font-display text-2xl font-bold text-primary">{value}</p><p className="mt-1 text-xs text-muted-foreground">{hint}</p>{action}</div>;
}

function calendarDays(month: string): (string | null)[] {
  const [y = 0, m = 1] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7;
  const cells: (string | null)[] = Array.from({ length: offset }, () => null);
  for (let day = 1; day <= count; day += 1) cells.push(new Date(Date.UTC(y, m - 1, day)).toISOString().slice(0, 10));
  while (cells.length % 7) cells.push(null);
  return cells;
}

function PlanDialog({ patients, charges, onClose, onSaved }: { patients: FinancePatient[]; charges: Charge[]; onClose: () => void; onSaved: () => void }) {
  const first = patients[0];
  const [f, setF] = useState({ patient_id: first?.id ?? "", name: "Novo plano", service_type: first?.service_type ?? "dieta", plan_start_date: todayISO(), plan_end_date: addDays(todayISO(), 30), plan_price: String(first?.plan_price ?? ""), installments: "1", payment_method: "pix", notes: "" });
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof f, value: string) => setF((old) => ({ ...old, [key]: value }));
  const selectPatient = (id: string) => {
    const p = patients.find((item) => item.id === id);
    setF((old) => ({ ...old, patient_id: id, service_type: p?.service_type ?? old.service_type, plan_price: String(p?.plan_price ?? old.plan_price) }));
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const invalid = validatePlan(f);
    if (invalid) { toast.error(invalid); return; }
    setBusy(true);
    const installments = Math.max(1, Math.min(24, Math.floor(Number(f.installments) || 1)));
    const { data: plan, error } = await db.from("patient_financial_plans").insert({ patient_id: f.patient_id, name: f.name.trim() || "Plano", service_type: f.service_type, start_date: f.plan_start_date, end_date: f.plan_end_date, total_amount: Number(f.plan_price.replace(",", ".")), installments, payment_method: f.payment_method, notes: f.notes.trim() || null }).select("id").single();
    if (error) { setBusy(false); toast.error(error.message); return; }
    const rows = buildInstallments(Number(f.plan_price.replace(",", ".")), installments, f.plan_start_date, f.payment_method).map((c) => ({ ...c, patient_id: f.patient_id, plan_id: plan.id, is_manual: false, notes: f.notes.trim() || null }));
    const { error: chargeError } = await db.from("patient_charges").insert(rows);
    if (chargeError) {
      await db.from("patient_financial_plans").delete().eq("id", plan.id);
      setBusy(false); toast.error(chargeError.message); return;
    }
    const patient = patients.find((p) => p.id === f.patient_id);
    if (!patient?.plan_start_date || f.plan_start_date >= patient.plan_start_date) {
      const allOpenDates = [...charges.filter((c) => c.patient_id === f.patient_id && c.status === "a_faturar").map((c) => c.due_date), ...rows.filter((c) => c.status === "a_faturar").map((c) => c.due_date)].sort();
      await db.from("patients").update({ service_type: f.service_type, plan_price: Number(f.plan_price.replace(",", ".")), plan_start_date: f.plan_start_date, plan_end_date: f.plan_end_date, payment_method: f.payment_method, installments, billing_cycle: installments === 3 ? "trimestral" : installments === 6 ? "semestral" : "mensal", payment_due_date: allOpenDates[0] ?? null }).eq("id", f.patient_id);
    }
    setBusy(false); toast.success("Novo ciclo e parcelas adicionados ao histórico"); onSaved(); onClose();
  };
  return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>Novo plano ou renovação</DialogTitle><DialogDescription>Um novo ciclo será criado sem alterar ou excluir os ciclos anteriores.</DialogDescription></DialogHeader><form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
    <Field label="Paciente" full><Select value={f.patient_id} onValueChange={selectPatient}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{patients.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name}</SelectItem>)}</SelectContent></Select></Field>
    <Field label="Nome do ciclo" full><Input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Ex.: Trimestral · renovação 2" required /></Field>
    <Field label="Serviço"><Select value={f.service_type} onValueChange={(v) => set("service_type", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(SERVICE_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select></Field>
    <Field label="Método"><Select value={f.payment_method} onValueChange={(v) => set("payment_method", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(METHOD_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select></Field>
    <Field label="Início"><Input type="date" value={f.plan_start_date} onChange={(e) => set("plan_start_date", e.target.value)} required /></Field>
    <Field label="Fim"><Input type="date" value={f.plan_end_date} onChange={(e) => set("plan_end_date", e.target.value)} required /></Field>
    <Field label="Valor total (R$)"><Input inputMode="decimal" value={f.plan_price} onChange={(e) => set("plan_price", e.target.value)} required /></Field>
    <Field label="Número de parcelas"><Input type="number" min={1} max={24} value={f.installments} onChange={(e) => set("installments", e.target.value)} required /></Field>
    <Field label="Observações" full><Textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} maxLength={500} /></Field>
    <div className="rounded-lg bg-muted/50 p-3 text-sm sm:col-span-2">{buildInstallments(Number(f.plan_price.replace(",", ".")) || 0, Number(f.installments) || 1, f.plan_start_date, f.payment_method).map((c) => <p key={c.installment_number}>{c.installment_number}/{c.installments_total} · {br(c.due_date)} · {brl(c.amount)} · {CHARGE_LABELS[c.status]}</p>)}</div>
    <DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy || !f.patient_id}>{busy ? "Salvando..." : "Adicionar ciclo e parcelas"}</Button></DialogFooter>
  </form></DialogContent></Dialog>;
}

function ChargeDialog({ patients, charge, onClose, onSaved }: { patients: FinancePatient[]; charge?: Charge; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ patient_id: charge?.patient_id ?? patients[0]?.id ?? "", due_date: charge?.due_date ?? todayISO(), amount: String(charge?.amount ?? ""), installment_number: String(charge?.installment_number ?? 1), installments_total: String(charge?.installments_total ?? 1), method: charge?.method ?? "pix", status: charge?.status ?? "recebido", paid_on: charge?.paid_on ?? todayISO(), notes: charge?.notes ?? "" });
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof f, value: string) => setF((old) => ({ ...old, [key]: value }));
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(f.amount.replace(",", "."));
    if (!f.patient_id || !f.due_date || !(amount > 0)) { toast.error("Informe paciente, data e valor válido."); return; }
    const values = { patient_id: f.patient_id, due_date: f.due_date, amount, installment_number: Math.max(1, Number(f.installment_number) || 1), installments_total: Math.max(1, Number(f.installments_total) || 1), method: f.method, status: f.status, paid_on: f.status === "recebido" ? f.paid_on || f.due_date : null, notes: f.notes.trim() || null, is_manual: true };
    if (values.installment_number > values.installments_total) { toast.error("A parcela não pode ser maior que o total de parcelas."); return; }
    setBusy(true);
    const { error } = charge ? await db.from("patient_charges").update(values).eq("id", charge.id).eq("is_manual", true) : await db.from("patient_charges").insert(values);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(charge ? "Lançamento atualizado" : "Pagamento retroativo adicionado"); onSaved(); onClose();
  };
  return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>{charge ? "Editar lançamento retroativo" : "Lançamento manual retroativo"}</DialogTitle><DialogDescription>Use a data de competência original. Os indicadores e o histórico serão atualizados imediatamente.</DialogDescription></DialogHeader><form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
    <Field label="Paciente" full><Select value={f.patient_id} onValueChange={(v) => set("patient_id", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{patients.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name}</SelectItem>)}</SelectContent></Select></Field>
    <Field label="Data / competência"><Input type="date" value={f.due_date} onChange={(e) => set("due_date", e.target.value)} required /></Field>
    <Field label="Valor (R$)"><Input inputMode="decimal" value={f.amount} onChange={(e) => set("amount", e.target.value)} required /></Field>
    <Field label="Parcela"><Input type="number" min={1} value={f.installment_number} onChange={(e) => set("installment_number", e.target.value)} /></Field>
    <Field label="Total de parcelas no ciclo"><Input type="number" min={1} value={f.installments_total} onChange={(e) => set("installments_total", e.target.value)} /></Field>
    <Field label="Método"><Select value={f.method} onValueChange={(v) => set("method", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(METHOD_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select></Field>
    <Field label="Status"><Select value={f.status} onValueChange={(v) => set("status", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(CHARGE_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select></Field>
    {f.status === "recebido" && <Field label="Data efetiva do pagamento" full><Input type="date" value={f.paid_on} onChange={(e) => set("paid_on", e.target.value)} required /></Field>}
    <Field label="Ciclo / observação" full><Textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Ex.: parcela 2/3 do plano trimestral de 2025" maxLength={500} /></Field>
    <DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? "Salvando..." : "Salvar lançamento"}</Button></DialogFooter>
  </form></DialogContent></Dialog>;
}

function GoalDialog({ value, onClose, onSaved }: { value: number; onClose: () => void; onSaved: () => void }) {
  const [goal, setGoal] = useState(String(value || ""));
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const monthly_goal = Number(goal.replace(",", "."));
    if (!(monthly_goal > 0)) { toast.error("Informe uma meta maior que zero."); return; }
    setBusy(true);
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { setBusy(false); toast.error("Sua sessão expirou."); return; }
    const { error } = await db.from("consultancy_finance_settings").upsert({ professional_id: auth.user.id, monthly_goal });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Meta mensal atualizada"); onSaved(); onClose();
  };
  return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent><DialogHeader><DialogTitle>Meta mensal de faturamento</DialogTitle><DialogDescription>A meta é geral da consultoria e fica salva para os próximos meses.</DialogDescription></DialogHeader><form onSubmit={save} className="space-y-4"><Field label="Meta mensal (R$)"><Input autoFocus inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value)} required /></Field><DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy}>Salvar meta</Button></DialogFooter></form></DialogContent></Dialog>;
}

function ForecastDialog({ patients, forecasts, byId, onClose, onSaved, onDelete }: { patients: FinancePatient[]; forecasts: Forecast[]; byId: Map<string, FinancePatient>; onClose: () => void; onSaved: () => void; onDelete: (id: string) => void }) {
  const [f, setF] = useState({ patient_id: patients[0]?.id ?? "", month: todayISO().slice(0, 7), amount: String(patients[0]?.plan_price ?? ""), notes: "" });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(f.amount.replace(",", "."));
    if (!f.patient_id || !f.month || !(amount > 0)) { toast.error("Informe paciente, mês e valor estimado."); return; }
    const { error } = await db.from("renewal_forecasts").insert({ patient_id: f.patient_id, expected_month: `${f.month}-01`, amount, notes: f.notes.trim() || null });
    if (error) { toast.error(error.message); return; }
    toast.success("Previsão adicionada sem alterar o faturamento contratado"); onSaved(); setF((old) => ({ ...old, amount: "", notes: "" }));
  };
  return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Previsões de renovação</DialogTitle><DialogDescription>Estimativas ficam em “A faturar” e nunca entram como venda fechada.</DialogDescription></DialogHeader><form onSubmit={save} className="space-y-3"><Field label="Paciente"><Select value={f.patient_id} onValueChange={(v) => setF({ ...f, patient_id: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{patients.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name}</SelectItem>)}</SelectContent></Select></Field><div className="grid grid-cols-2 gap-3"><Field label="Mês previsto"><Input type="month" value={f.month} onChange={(e) => setF({ ...f, month: e.target.value })} /></Field><Field label="Valor estimado"><Input inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field></div><Field label="Observação"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field><Button type="submit" className="w-full"><Plus />Adicionar previsão</Button></form><div className="mt-5 space-y-2">{forecasts.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma previsão cadastrada.</p> : forecasts.map((item) => <div key={item.id} className="flex items-center gap-2 rounded-lg border p-3 text-sm"><div className="min-w-0 flex-1"><p className="font-medium">{byId.get(item.patient_id)?.full_name ?? "Paciente"}</p><p className="text-xs text-muted-foreground">{monthName(item.expected_month.slice(0, 7))} · {brl(Number(item.amount))}{item.notes ? ` · ${item.notes}` : ""}</p></div><Button variant="ghost" size="icon" aria-label="Excluir previsão" onClick={() => onDelete(item.id)}><Trash2 className="h-4 w-4" /></Button></div>)}</div></DialogContent></Dialog>;
}

function PatientFinancialHistory({ patient, plans, charges }: { patient: FinancePatient | undefined; plans: FinancialPlanRecord[]; charges: Charge[] }) {
  const months = [...new Set(charges.map((c) => c.due_date.slice(0, 7)))].sort().reverse();
  const ordered = [...plans].sort((a, b) => a.start_date.localeCompare(b.start_date));
  const cycleNumber = new Map(ordered.map((p, index) => [p.id, index + 1]));
  return <section className="space-y-4 rounded-xl border bg-card p-5"><div><h3 className="flex items-center gap-2 font-display text-lg font-semibold"><ReceiptText className="h-5 w-5 text-primary" />Histórico financeiro · {patient?.full_name ?? "Paciente"}</h3><p className="text-sm text-muted-foreground">Ciclos, renovações e competências preservados em ordem cronológica.</p></div><div className="grid gap-4 lg:grid-cols-2"><div><p className="mb-2 text-sm font-semibold">Planos e renovações</p>{ordered.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum ciclo criado pela nova central. As cobranças antigas continuam na linha do tempo.</p> : <div className="space-y-2">{[...ordered].reverse().map((p) => <div key={p.id} className="rounded-lg border p-3 text-sm"><div className="flex justify-between gap-2"><p className="font-semibold">{cycleNumber.get(p.id) === 1 ? "Ciclo inicial" : `Renovação ${Number(cycleNumber.get(p.id)) - 1}`} · {p.name}</p><Badge variant="outline">{brl(Number(p.total_amount))}</Badge></div><p className="mt-1 text-muted-foreground">{br(p.start_date)} a {br(p.end_date)} · {p.installments}x · {SERVICE_LABELS[p.service_type as ServiceType] ?? p.service_type}</p>{p.notes && <p className="mt-1 text-xs">{p.notes}</p>}</div>)}</div>}</div><div><p className="mb-2 text-sm font-semibold">Meses acompanhados</p>{months.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma cobrança registrada.</p> : <div className="max-h-80 space-y-1 overflow-y-auto">{months.map((month) => { const rows = charges.filter((c) => c.due_date.slice(0, 7) === month); const total = rows.reduce((s, c) => s + Number(c.amount), 0); return <div key={month} className="flex items-center justify-between rounded-md bg-muted/40 px-3 py-2 text-sm"><span>{monthName(month)} <span className="text-xs text-muted-foreground">· {rows.length} parcela{rows.length === 1 ? "" : "s"}</span></span><span className="font-medium">{brl(total)}</span></div>; })}</div>}</div></div></section>;
}

function Field({ label, full, children }: { label: string; full?: boolean; children: React.ReactNode }) {
  return <div className={`space-y-1.5 ${full ? "sm:col-span-2" : ""}`}><Label>{label}</Label>{children}</div>;
}
