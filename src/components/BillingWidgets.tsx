import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, MessageCircle, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CHARGE_LABELS, CHURN_REASONS, METHOD_LABELS, chargeMessage, chargeNeedsAttention, whatsappLink, type ChargeStatus, type PaymentMethod } from "@/lib/billing";
import { addDays, todayISO } from "@/lib/patient-dashboard";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const br = (d?: string | null) => (d ? d.split("-").reverse().join("/") : "—");

export type Charge = { id: string; patient_id: string; due_date: string; amount: number; installment_number: number; installments_total: number; method: string; status: string; paid_on: string | null; snoozed_until: string | null; plan_id: string | null; is_manual: boolean; notes: string | null };

export const chargesQuery = {
  queryKey: ["patient-charges"],
  queryFn: async (): Promise<Charge[]> => {
    const { data, error } = await db.from("patient_charges").select("*").order("due_date").limit(5000);
    if (error) throw error;
    return data ?? [];
  },
};

function useChargeActions() {
  const qc = useQueryClient();
  const update = async (id: string, values: Record<string, unknown>, msg: string) => {
    const { error } = await db.from("patient_charges").update(values).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success(msg);
    qc.invalidateQueries({ queryKey: ["patient-charges"] });
  };
  return {
    receive: (id: string) => update(id, { status: "recebido", paid_on: todayISO() }, "Parcela marcada como recebida"),
    snooze: (id: string) => update(id, { snoozed_until: addDays(todayISO(), 1) }, "Vou lembrar amanhã"),
    reopen: (id: string) => update(id, { status: "a_faturar", paid_on: null }, "Parcela reaberta"),
  };
}

type P = { id: string; full_name: string; whatsapp?: string | null };

/** Pop-up on entering the dashboard listing manual charges due today or overdue. */
export function ChargesAlert({ patients }: { patients: P[] }) {
  const { data: charges = [] } = useQuery(chargesQuery);
  const today = todayISO();
  const due = charges.filter((c) => chargeNeedsAttention(c, today));
  const [open, setOpen] = useState(false);
  const key = `ccg-charges-alert-${today}`;
  useEffect(() => { if (due.length && sessionStorage.getItem(key) !== "1") setOpen(true); }, [due.length, key]);
  const close = () => { sessionStorage.setItem(key, "1"); setOpen(false); };
  const a = useChargeActions();
  const byId = new Map(patients.map((p) => [p.id, p]));
  return (
    <Dialog open={open && due.length > 0} onOpenChange={(v) => (v ? setOpen(true) : close())}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Aviso de cobrança</DialogTitle>
          <DialogDescription>{due.length} parcela{due.length === 1 ? "" : "s"} vencendo hoje ou em atraso aguardando pagamento.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {due.map((c) => {
            const p = byId.get(c.patient_id);
            const link = p ? whatsappLink(p.whatsapp, chargeMessage(p.full_name, Number(c.amount), c.due_date)) : null;
            return (
              <div key={c.id} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{p?.full_name ?? "Paciente"}</p>
                  <Badge variant={c.due_date < today ? "destructive" : "outline"}>{c.due_date < today ? `Atrasada · ${br(c.due_date)}` : "Vence hoje"}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">{brl(Number(c.amount))} · parcela {c.installment_number}/{c.installments_total} · {METHOD_LABELS[c.method as PaymentMethod] ?? c.method}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => a.receive(c.id)}><Check className="h-4 w-4" />Marcar como recebido</Button>
                  <Button size="sm" variant="outline" onClick={() => a.snooze(c.id)}><Clock className="h-4 w-4" />Lembrar amanhã</Button>
                  {link ? <Button size="sm" variant="outline" asChild><a href={link} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" />Cobrar no WhatsApp</a></Button>
                    : <span className="self-center text-xs text-muted-foreground">Sem WhatsApp cadastrado</span>}
                </div>
              </div>
            );
          })}
        </div>
        <DialogFooter><Button variant="ghost" onClick={close}>Fechar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Installments list inside the patient's details. */
export function PatientCharges({ patient }: { patient: P }) {
  const { data: all = [] } = useQuery(chargesQuery);
  const charges = all.filter((c) => c.patient_id === patient.id);
  const a = useChargeActions();
  const today = todayISO();
  if (!charges.length) return <p className="text-sm text-muted-foreground">Nenhuma parcela gerada. Edite o paciente e salve o plano para gerar.</p>;
  const received = charges.filter((c) => c.status !== "a_faturar").reduce((s, c) => s + Number(c.amount), 0);
  const pending = charges.filter((c) => c.status === "a_faturar").reduce((s, c) => s + Number(c.amount), 0);
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">Parcelas · <span className="font-normal text-muted-foreground">Recebido/faturado {brl(received)} · A receber {brl(pending)}</span></p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {charges.map((c) => {
          const late = c.status === "a_faturar" && c.due_date < today;
          const link = whatsappLink(patient.whatsapp, chargeMessage(patient.full_name, Number(c.amount), c.due_date));
          return (
            <div key={c.id} className={`rounded-lg border bg-card p-2 text-sm ${late ? "border-destructive" : ""}`}>
              <div className="flex items-center justify-between gap-2">
                <span>{c.installment_number}/{c.installments_total} · {br(c.due_date)}</span>
                <Badge variant={c.status === "a_faturar" ? (late ? "destructive" : "outline") : "default"}>{CHARGE_LABELS[c.status as ChargeStatus] ?? c.status}</Badge>
              </div>
              <p className="font-medium">{brl(Number(c.amount))} <span className="text-xs font-normal text-muted-foreground">{METHOD_LABELS[c.method as PaymentMethod] ?? c.method}</span></p>
              <div className="mt-1 flex gap-1">
                {c.status === "a_faturar" ? <Button size="sm" variant="outline" className="h-7" onClick={() => a.receive(c.id)}>Recebido</Button>
                  : c.status === "recebido" && <Button size="sm" variant="ghost" className="h-7" onClick={() => a.reopen(c.id)}>Desfazer</Button>}
                {c.status === "a_faturar" && link && <Button size="sm" variant="ghost" className="h-7" asChild><a href={link} target="_blank" rel="noreferrer" aria-label="Cobrar no WhatsApp"><MessageCircle className="h-4 w-4" /></a></Button>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Asks why the patient did not renew; saves reasons as tags. */
export function ChurnDialog({ patient, open, onDone }: { patient: { id: string; full_name: string; churn_reasons?: string[] | null; churn_note?: string | null }; open: boolean; onDone: () => void }) {
  const qc = useQueryClient();
  const [sel, setSel] = useState<string[]>([]);
  const [note, setNote] = useState("");
  useEffect(() => { if (open) { setSel(patient.churn_reasons ?? []); setNote(patient.churn_note ?? ""); } }, [open, patient]);
  async function save() {
    const { error } = await db.from("patients").update({ churn_reasons: sel, churn_note: note.trim().slice(0, 500) || null }).eq("id", patient.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Motivo registrado");
    qc.invalidateQueries({ queryKey: ["patients"] });
    onDone();
  }
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onDone()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Por que {patient.full_name.split(" ")[0]} não renovou?</DialogTitle>
          <DialogDescription>Os motivos viram tags no paciente. Pode escolher mais de um.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {CHURN_REASONS.map((r) => {
            const on = sel.includes(r);
            return <Button key={r} type="button" size="sm" variant={on ? "default" : "outline"} className="rounded-full" onClick={() => setSel(on ? sel.filter((x) => x !== r) : [...sel, r])}>{r}</Button>;
          })}
        </div>
        <Textarea placeholder="Observação (opcional)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        <DialogFooter>
          <Button variant="ghost" onClick={onDone}>Pular</Button>
          <Button onClick={save} disabled={!sel.length}>Salvar motivo</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
