import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { chargesQuery } from "@/components/BillingWidgets";
import { CHURN_REASONS, financialRenewalStats } from "@/lib/billing";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { dietStatus } from "@/lib/diet-validity";
import { accessStatus, addDays, daysBetween, todayISO } from "@/lib/patient-dashboard";
import { FinancialManagement, financialPlansQuery } from "@/components/FinancialManagement";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number) => `${Math.round(v * 100)}%`;

function useMetricsData() {
  return useQuery({
    queryKey: ["consultancy-metrics"],
    queryFn: async () => {
      const since = addDays(todayISO(), -30);
      const [p, d, m, w] = await Promise.all([
        supabase.from("patients").select("id, full_name, whatsapp, churn_reasons, user_id, service_type, billing_cycle, plan_price, plan_start_date, plan_end_date, feedback_15d_date, feedback_30d_date, created_at"),
        supabase.from("diets").select("patient_id, is_active, start_date, end_date, created_at"),
        supabase.from("daily_meal_logs").select("patient_id, log_date").gte("log_date", since).limit(5000),
        supabase.from("workout_logs").select("patient_id, log_date").gte("log_date", since).limit(5000),
      ]);
      for (const r of [p, d, m, w]) if (r.error) throw r.error;
      return { patients: p.data!, diets: d.data!, logs: [...m.data!, ...w.data!] };
    },
  });
}

export function ConsultancyMetrics() {
  const { data, isLoading } = useMetricsData();
  const { data: allCharges = [] } = useQuery(chargesQuery);
  const { data: allPlans = [] } = useQuery(financialPlansQuery);
  const [who, setWho] = useState("todos");
  if (isLoading || !data) return <p className="text-muted-foreground">Carregando métricas...</p>;
  const today = todayISO();
  const one = who !== "todos" ? data.patients.find((p) => p.id === who) : undefined;
  const patients = one ? [one] : data.patients;
  const ids = new Set(patients.map((p) => p.id));
  const diets = data.diets.filter((d) => ids.has(d.patient_id));
  const logs = data.logs.filter((l) => ids.has(l.patient_id));
  const charges = allCharges.filter((c) => ids.has(c.patient_id));
  const plans = allPlans.filter((p) => ids.has(p.patient_id));
  const churnCounts = CHURN_REASONS.map((name) => ({ name, value: patients.filter((p) => (p.churn_reasons ?? []).includes(name)).length })).filter((c) => c.value > 0);
  const maxChurn = Math.max(...churnCounts.map((c) => c.value), 1);

  const rows = patients.map((p) => {
    const mine = diets.filter((d) => d.patient_id === p.id);
    const active = mine.some((d) => dietStatus(d) === "ativo");
    const upcoming = mine.some((d) => dietStatus(d) === "agendado");
    const ended = mine.filter((d) => d.end_date && d.end_date < today);
    const days = new Set(logs.filter((l) => l.patient_id === p.id).map((l) => l.log_date));
    const lastLog = [...days].sort().pop();
    return { p, mine, active, upcoming, ended, days, lastLog, access: accessStatus(!!p.user_id, active) };
  });
  const actives = rows.filter((r) => r.access === "ativo");

  const financeStats = financialRenewalStats(plans, today);
  const withEnded = rows.filter((r) => r.ended.length > 0);
  const legacyRetained = withEnded.filter((r) => r.active || r.upcoming).length;
  const hasFinancialCycles = plans.length > 0;
  const retention = hasFinancialCycles ? financeStats.retentionRate : (withEnded.length ? legacyRetained / withEnded.length : 0);
  const renewal = hasFinancialCycles ? financeStats.renewalRate : retention;
  const retained = hasFinancialCycles ? financeStats.retainedPatients : legacyRetained;
  const retentionBase = hasFinancialCycles ? financeStats.patientsWithEndedCycle : withEnded.length;
  const month = today.slice(0, 7);
  const financialChurned = patients.filter((p) => {
    const mine = plans.filter((plan) => plan.patient_id === p.id);
    if (!mine.length) return false;
    const active = mine.some((plan) => plan.start_date <= today && plan.end_date >= today);
    const upcoming = mine.some((plan) => plan.start_date > today);
    return !active && !upcoming && mine.some((plan) => plan.end_date.slice(0, 7) === month && plan.end_date < today);
  }).length;
  const legacyChurned = rows.filter((r) => !r.active && !r.upcoming && r.ended.some((d) => d.end_date!.slice(0, 7) === month)).length;
  const churned = hasFinancialCycles ? financialChurned : legacyChurned;
  const churnBase = actives.length + churned;
  const churn = churnBase ? churned / churnBase : 0;

  const billedCharges = charges.filter((c) => c.status !== "a_faturar");
  const lifetimePatients = new Set(billedCharges.map((c) => c.patient_id));
  const avgLtv = lifetimePatients.size ? billedCharges.reduce((s, c) => s + Number(c.amount), 0) / lifetimePatients.size : 0;
  const lifetimes = [...lifetimePatients].map((id) => {
    const dates = billedCharges.filter((c) => c.patient_id === id).map((c) => c.due_date).sort();
    const first = dates[0] ?? today;
    const last = dates.at(-1) ?? first;
    return Math.max(1, daysBetween(first, last) / 30.44 + 1);
  });
  const avgMonths = lifetimes.length ? lifetimes.reduce((s, n) => s + n, 0) / lifetimes.length : 0;

  const adherence = (n: number) => {
    if (!actives.length) return 0;
    const from = addDays(today, -(n - 1));
    return actives.reduce((s, r) => s + [...r.days].filter((d) => d >= from && d <= today).length / n, 0) / actives.length;
  };
  const fbOverdue = (d?: string | null) => !!d && daysBetween(today, d) < 0 && daysBetween(today, d) > -15;
  const fbOnTime = actives.length ? actives.filter((r) => !fbOverdue(r.p.feedback_15d_date) && !fbOverdue(r.p.feedback_30d_date)).length / actives.length : 0;
  const atRisk = actives
    .map((r) => ({ name: r.p.full_name, idle: r.lastLog ? daysBetween(r.lastLog, today) : null }))
    .filter((r) => r.idle === null || r.idle > 5)
    .sort((a, b) => (b.idle ?? 999) - (a.idle ?? 999));

  return (
    <div className="space-y-10">
      <FinancialManagement patients={data.patients} charges={allCharges} plans={allPlans} who={who} onWhoChange={setWho} />

      <section className="space-y-3 border-t pt-8">
        <div><h2 className="text-lg font-semibold">Gestão de clientes e retenção{one ? ` · ${one.full_name}` : ""}</h2><p className="text-sm text-muted-foreground">Renovações usam os ciclos da central financeira; históricos antigos sem ciclos continuam usando os planos alimentares.</p></div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Kpi label="Taxa de renovação" value={pct(renewal)} hint={`${financeStats.renewedCycles} ciclo(s) renovado(s)`} info="Percentual de ciclos financeiros concluídos que possuem um ciclo posterior. Cada renovação permanece vinculada ao histórico do mesmo paciente." />
          <Kpi label="Taxa de retenção" value={pct(retention)} hint={`${retained} de ${retentionBase} pacientes renovaram`} info="Dos pacientes que concluíram um ciclo, quantos possuem um ciclo posterior. Para históricos antigos sem ciclos financeiros, usa plano alimentar vigente ou agendado." />
          <Kpi label="Churn do mês" value={pct(churn)} hint={`${churned} paciente(s) sem renovação`} info="Pacientes cujo último ciclo terminou neste mês sem um plano vigente ou futuro, em relação aos ativos somados aos que saíram." />
          <Kpi label="LTV histórico" value={brl(avgLtv)} hint={`Permanência média de ${avgMonths.toFixed(1)} meses`} info="Soma média das parcelas faturadas e recebidas por paciente, considerando todo o histórico de cobranças — não apenas o plano atual." />
        </div>
      </section>

      <section className="space-y-3">
        <div className="rounded-xl border bg-card p-5">
          <p className="font-semibold">Por que não renovaram</p>
          <p className="mb-3 text-xs text-muted-foreground">Motivos registrados ao bloquear o acesso de pacientes.</p>
          {churnCounts.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum motivo registrado ainda.</p> : (
            <ul className="space-y-2">
              {churnCounts.sort((a, b) => b.value - a.value).map((c) => (
                <li key={c.name} className="grid grid-cols-[10rem_1fr_2rem] items-center gap-2 text-sm">
                  <span>{c.name}</span>
                  <div className="h-3 rounded-full bg-muted"><div className="h-3 rounded-full bg-accent" style={{ width: `${(c.value / maxChurn) * 100}%` }} /></div>
                  <b className="text-right">{c.value}</b>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Adesão e engajamento</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Kpi label="Cumprimento (7 dias)" value={pct(adherence(7))} hint="Dias com registros de refeição/treino" info="Média, entre os pacientes ativos, dos dias da última semana em que registraram alguma refeição ou treino no app." />
          <Kpi label="Cumprimento (30 dias)" value={pct(adherence(30))} hint="Dias com registros de refeição/treino" info="Mesma conta do cumprimento de 7 dias, considerando os últimos 30 dias." />
          <Kpi label="Feedbacks em dia" value={pct(fbOnTime)} hint="Pacientes ativos sem feedback atrasado" info="Percentual dos pacientes ativos sem feedback de 15 ou 30 dias atrasado." />
        </div>
        <div className="rounded-xl border bg-card p-5">
          <p className="mb-3 font-semibold">Pacientes em risco (mais de 5 dias sem registros)</p>
          {atRisk.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum paciente em risco.</p> : (
            <ul className="divide-y">
              {atRisk.map((r) => (
                <li key={r.name} className="flex items-center justify-between py-2 text-sm">
                  <span>{r.name}</span>
                  <Badge variant={r.idle === null || r.idle > 10 ? "destructive" : "secondary"}>{r.idle === null ? "Sem registros em 30 dias" : `${r.idle} dias sem registro`}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

function Kpi({ label, value, hint, info }: { label: string; value: string; hint?: string; info?: string }) {
  return (
    <div className="rounded-xl border bg-card p-5">
      <p className="flex items-center gap-1 text-sm text-muted-foreground">{label}
        {info && (
          <Popover>
            <PopoverTrigger aria-label={`O que é ${label}`} className="rounded-full p-0.5 hover:text-foreground"><Info className="h-3.5 w-3.5" /></PopoverTrigger>
            <PopoverContent className="w-64 text-sm">{info}</PopoverContent>
          </Popover>
        )}
      </p>
      <p className="mt-1 font-display text-3xl font-bold text-primary">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
