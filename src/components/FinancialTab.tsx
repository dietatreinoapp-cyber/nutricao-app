import { useQuery } from "@tanstack/react-query";
import { CreditCard, MessageSquareText, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { dietStatus } from "@/lib/diet-validity";
import { CYCLE_LABELS, PAYMENT_LABELS, SERVICE_LABELS, daysBetween, monthlyValue, paymentStatus, todayISO, type BillingCycle, type ServiceType } from "@/lib/patient-dashboard";
import { ADHERENCE_OPTIONS } from "@/lib/monitoring";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const br = (d?: string | null) => (d ? d.split("-").reverse().join("/") : "—");
const money = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function FinancialTab({ patientId }: { patientId: string }) {
  const today = todayISO();
  const { data } = useQuery({
    queryKey: ["financial", patientId],
    queryFn: async () => {
      const [p, d] = await Promise.all([
        supabase.from("patients").select("service_type, billing_cycle, plan_price, payment_due_date").eq("id", patientId).maybeSingle(),
        supabase.from("diets").select("is_active, start_date, end_date").eq("patient_id", patientId),
      ]);
      return { p: p.data, diets: d.data ?? [] };
    },
  });
  if (!data?.p) return <p className="text-muted-foreground">Carregando…</p>;
  const { p } = data;
  const status = paymentStatus(p.payment_due_date, today);
  const current = data.diets.filter((x) => dietStatus(x) === "ativo").sort((a, b) => (b.end_date ?? "").localeCompare(a.end_date ?? ""))[0];
  const daysLeft = current?.end_date ? daysBetween(today, current.end_date) : null;
  const tone = status === "em_atraso" ? "border-destructive" : status === "a_vencer" ? "border-accent" : "border-primary";
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className={`rounded-xl border-2 bg-card p-5 ${tone}`}>
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><CreditCard className="h-4 w-4" />Status do pagamento</p>
        <p className="mt-2 text-2xl font-bold">{PAYMENT_LABELS[status]}</p>
        <p className="text-sm text-muted-foreground">Próximo vencimento: {br(p.payment_due_date)}</p>
        {status === "em_atraso" && <p className="mt-2 text-sm font-medium text-destructive">Seu pagamento está pendente. Fale com seu nutricionista para renovar.</p>}
        {status === "a_vencer" && <p className="mt-2 text-sm font-medium">Seu plano vence em breve.</p>}
      </div>
      <div className="rounded-xl border bg-card p-5">
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Wallet className="h-4 w-4" />Plano contratado</p>
        <p className="mt-2 text-xl font-bold">{SERVICE_LABELS[p.service_type as ServiceType] ?? p.service_type}</p>
        <p className="text-sm text-muted-foreground">{CYCLE_LABELS[p.billing_cycle as BillingCycle] ?? p.billing_cycle}
          {p.plan_price != null && <> · {money(Number(p.plan_price))} ({money(monthlyValue(Number(p.plan_price), p.billing_cycle))}/mês)</>}</p>
        {current ? (
          <p className="mt-2 text-sm">Plano vigente: {br(current.start_date)} até {br(current.end_date)}
            {daysLeft != null && <Badge variant="outline" className="ml-2">{daysLeft === 0 ? "Vence hoje" : `Faltam ${daysLeft} dia${daysLeft === 1 ? "" : "s"}`}</Badge>}</p>
        ) : <p className="mt-2 text-sm text-muted-foreground">Sem plano vigente.</p>}
      </div>
    </div>
  );
}

/** Weekly check-ins sent by the patient (visible to the professional). */
export function CheckinHistory({ patientId }: { patientId: string }) {
  const { data = [] } = useQuery({
    queryKey: ["weekly-checkins", patientId],
    queryFn: async () => {
      const { data } = await db.from("weekly_checkins").select("*").eq("patient_id", patientId).order("week_date", { ascending: false }).limit(12);
      return data ?? [];
    },
  });
  return (
    <div className="rounded-xl border bg-card p-5">
      <h3 className="mb-3 flex items-center gap-2 font-semibold"><MessageSquareText className="h-4 w-4" />Check-ins semanais</h3>
      {data.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum check-in enviado ainda.</p> : (
        <ul className="divide-y">
          {data.map((c: { id: string; week_date: string; weight_kg: number | null; diet_mode: string; diet_adherence: string | null; estimated_daily_kcal: number | null; trains_with_consultancy: boolean | null; feedback: string | null; hunger_periods?: string[] | null; hunger_intensity?: number | null; bowel_frequency?: string | null; bowel_consistency?: string | null; sleep_hours?: string | null; sleep_quality?: string | null }) => (
            <li key={c.id} className="space-y-1 py-3 text-sm">
              <p className="font-medium">{br(c.week_date)}{c.weight_kg != null && <> · {String(c.weight_kg).replace(".", ",")} kg</>}</p>
              <p className="text-muted-foreground">
                Dieta: {c.diet_mode === "manual" ? "registrou dia a dia" : c.diet_mode === "estimativa" ? ADHERENCE_OPTIONS.find((o) => o.key === c.diet_adherence)?.label : "já registrado / não preencheu"}
                {c.estimated_daily_kcal != null && <> (~{Math.round(Number(c.estimated_daily_kcal))} kcal/dia)</>}
                {" · "}Treino: {c.trains_with_consultancy == null ? "—" : c.trains_with_consultancy ? "pela consultoria" : "fora da consultoria"}
              </p>
              {(c.hunger_intensity != null || c.bowel_frequency || c.sleep_hours) && (
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {c.hunger_intensity != null && <span className="rounded-full bg-muted px-2 py-0.5">Fome {c.hunger_intensity}/10 · {(c.hunger_periods ?? []).join(", ") || "—"}</span>}
                  {c.bowel_frequency && <span className="rounded-full bg-muted px-2 py-0.5">Intestino: {c.bowel_frequency} · {c.bowel_consistency ?? "—"}</span>}
                  {c.sleep_hours && <span className="rounded-full bg-muted px-2 py-0.5">Sono: {c.sleep_hours} · {c.sleep_quality ?? "—"}</span>}
                </div>
              )}
              {c.feedback && <p className="rounded-md bg-muted p-2">“{c.feedback}”</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
