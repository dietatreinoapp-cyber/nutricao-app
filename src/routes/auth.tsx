import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getMyRole, homeFor } from "@/lib/session";
import logoFullGreen from "@/assets/logo-full-green.png.asset.json";
import logoFullLight from "@/assets/logo-full.png.asset.json";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>) => ({ mode: s["mode"] === "signup" ? "signup" : undefined }) as { mode?: "signup" },
  head: () => ({
    meta: [
      { title: "Entrar — Caio Correa Goulart" },
      { name: "description", content: "Acesse o ambiente do profissional ou do paciente." },
      { property: "og:title", content: "Entrar — Caio Correa Goulart" },
      { property: "og:description", content: "Acesse o ambiente do profissional ou do paciente." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { mode } = Route.useSearch();
  const navigate = useNavigate();
  const [signup, setSignup] = useState(mode === "signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (data.user) navigate({ to: homeFor(await getMyRole()) });
    });
  }, [navigate]);

  async function oauth(provider: "google" | "azure") {
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: window.location.origin + "/auth", ...(provider === "azure" ? { scopes: "email" } : {}) },
    });
    if (error) toast.error(error.message);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (signup) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: name }, emailRedirectTo: window.location.origin + "/auth" },
        });
        if (error) throw error;
        if (!data.session) {
          toast.success("Conta criada! Confirme seu e-mail para entrar.");
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      navigate({ to: homeFor(await getMyRole()) });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao autenticar");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center gap-4">
          <img src={logoFullGreen.url} alt="Caio Correa Goulart — Nutrição Esportiva e Clínica" className="w-64 dark:hidden" />
          <img src={logoFullLight.url} alt="Caio Correa Goulart — Nutrição Esportiva e Clínica" className="hidden w-64 dark:block" />
          <h1 className="text-xl font-bold">{signup ? "Criar conta" : "Entrar"}</h1>
        </div>
        <form onSubmit={submit} className="space-y-4">
          {signup && (
            <>
              <div className="space-y-1.5">
                <Label>Nome completo</Label>
                <Input required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
            </>
          )}
          <div className="space-y-1.5">
            <Label>E-mail</Label>
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Senha</Label>
            <Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Aguarde..." : signup ? "Criar conta" : "Entrar"}
          </Button>
        </form>
        <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />ou<span className="h-px flex-1 bg-border" /></div>
        <div className="space-y-2">
          <Button type="button" variant="outline" className="w-full" onClick={() => oauth("google")}>Entrar com Google</Button>
        </div>
        <button onClick={() => setSignup(!signup)} className="mt-4 w-full text-center text-sm text-muted-foreground hover:text-accent">
          {signup ? "Já tem conta? Entrar" : "Não tem conta? Criar agora"}
        </button>
      </div>
    </main>
  );
}
