import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PatientOnboardingButton } from "@/components/PatientOnboarding";
import { supportWhatsappUrl } from "@/lib/meal-replace";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
type Me = { id: string; full_name: string; email: string | null; whatsapp: string | null; professional_id: string };

function useMe() {
  return useQuery({
    queryKey: ["my-patient"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data } = await supabase.from("patients").select("*").eq("user_id", u.user!.id).maybeSingle();
      return data;
    },
  });
}

export function AccountSection() {
  const { data } = useMe();
  const me = data as Me | null | undefined;
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const change = async () => {
    if (next.length < 8) { toast.error("A nova senha precisa ter ao menos 8 caracteres"); return; }
    if (next !== confirm) { toast.error("As senhas não conferem"); return; }
    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const email = u.user?.email;
      if (!email) throw new Error("Sessão inválida");
      const { error: authErr } = await supabase.auth.signInWithPassword({ email, password: current });
      if (authErr) { toast.error("Senha atual incorreta"); return; }
      const { error } = await supabase.auth.updateUser({ password: next });
      if (error) { toast.error(error.message); return; }
      toast.success("Senha alterada");
      setOpen(false); setCurrent(""); setNext(""); setConfirm("");
    } finally { setBusy(false); }
  };
  return (
    <div className="space-y-1.5">
      <Row label="Nome" value={me?.full_name} />
      <Row label="E-mail" value={me?.email} />
      <Row label="Telefone" value={me?.whatsapp} />
      <Row label="Senha" value="••••••••" />
      {!open ? <Button size="sm" variant="outline" className="mt-1" onClick={() => setOpen(true)}>Alterar senha</Button> : (
        <div className="space-y-2 pt-1">
          <Input type="password" autoComplete="current-password" placeholder="Senha atual" value={current} onChange={(e) => setCurrent(e.target.value)} />
          <Input type="password" autoComplete="new-password" placeholder="Nova senha (mín. 8 caracteres)" value={next} onChange={(e) => setNext(e.target.value)} />
          <Input type="password" autoComplete="new-password" placeholder="Confirmar nova senha" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <div className="flex gap-2"><Button size="sm" disabled={busy || !current} onClick={change}>Salvar senha</Button><Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button></div>
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return <p className="flex justify-between gap-3"><span className="text-muted-foreground">{label}</span><span className="truncate text-right">{value || "—"}</span></p>;
}

export function HelpSection({ onBeforeStartTour }: { onBeforeStartTour?: () => void } = {}) {
  const { data } = useMe();
  const me = data as Me | null | undefined;
  const [showFeedback, setShowFeedback] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!me) return;
    const message = text.trim();
    if (!message) { toast.error("Escreva sua sugestão"); return; }
    setBusy(true);
    const { error } = await db.from("app_feedback").insert({ patient_id: me.id, professional_id: me.professional_id, message: message.slice(0, 2000) });
    setBusy(false);
    if (error) { toast.error("Não foi possível enviar agora"); return; }
    toast.success("Obrigado! Sua sugestão foi enviada ao nutricionista.");
    setText(""); setShowFeedback(false);
  };
  return (
    <div className="space-y-2">
      <PatientOnboardingButton {...(onBeforeStartTour ? { onBeforeStart: onBeforeStartTour } : {})} />
      <Button asChild variant="outline" className="w-full"><a href={supportWhatsappUrl()} target="_blank" rel="noopener noreferrer"><MessageCircle className="mr-2 h-4 w-4" />Falar no WhatsApp</a></Button>
      {!showFeedback ? <Button variant="outline" className="w-full" onClick={() => setShowFeedback(true)}>Feedback do app</Button> : (
        <div className="space-y-2">
          <Textarea rows={4} maxLength={2000} placeholder="Sugira melhorias para o app" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="flex gap-2"><Button size="sm" disabled={busy || !me} onClick={send}>Enviar</Button><Button size="sm" variant="ghost" onClick={() => setShowFeedback(false)}>Cancelar</Button></div>
        </div>
      )}
    </div>
  );
}
