import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Dumbbell, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { TRAINING_DIARY_URL, resolveNutritionAppOrigin } from "@/lib/partner-apps";
import { createTrainingTrainerLoginToken } from "@/lib/training-sso.functions";
import { watchTrainingResume } from "@/lib/training-resume";

/** Embeds the training app's full trainer assembly (Treino / Alunos / Biblioteca) via SSO. */
export function ProfessionalTrainingEmbed() {
  const issue = useServerFn(createTrainingTrainerLoginToken);
  const [src, setSrc] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const issuing = useRef(false);
  const requestId = useRef(0);
  const issueRef = useRef(issue);
  issueRef.current = issue;

  const open = async () => {
    if (issuing.current) return;
    issuing.current = true;
    const id = ++requestId.current;
    setBusy(true);
    setFailed(false);
    try {
      const { token } = await issueRef.current();
      if (id !== requestId.current) return;
      if (!token) throw new Error("Training trainer login unavailable");
      const theme = document.documentElement.classList.contains("dark") ? "dark" : "light";
      const params = new URLSearchParams({ embed: "1", trainer: "1", theme, parent: resolveNutritionAppOrigin() });
      setSrc(`${TRAINING_DIARY_URL}/?${params.toString()}#sso=${encodeURIComponent(token)}`);
    } catch {
      if (id !== requestId.current) return;
      setFailed(true);
      setSrc(null);
      toast.error("Não foi possível abrir a montagem de treinos. Confira se sua conta é treinador no app de treino.");
    } finally {
      if (id === requestId.current) {
        issuing.current = false;
        setBusy(false);
      }
    }
  };

  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    void openRef.current();
    return () => {
      requestId.current += 1;
      issuing.current = false;
    };
  }, []);

  useEffect(() => {
    if (!src) return;
    return watchTrainingResume({
      document,
      window,
      ...(navigator.wakeLock ? { wakeLock: navigator.wakeLock } : {}),
      onResume: () => {
        void openRef.current();
      },
    });
  }, [src]);

  if (busy && !src) {
    return (
      <div className="flex min-h-[calc(100dvh-10rem)] flex-col items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
        <p>Abrindo montagem de treinos…</p>
      </div>
    );
  }

  if (failed && !src) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-4 text-center">
        <p className="max-w-md text-sm text-muted-foreground">
          Não foi possível conectar ao app de treino. Use o mesmo e-mail de profissional aqui e de treinador (admin) lá.
        </p>
        <Button type="button" onClick={() => void open()} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Tentar novamente
        </Button>
      </div>
    );
  }

  return (
    <div className="-mx-6 flex min-h-[calc(100dvh-9rem)] flex-col md:-mx-8">
      <div className="flex flex-wrap items-center justify-between gap-2 px-6 pb-3 md:px-8">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Dumbbell className="h-4 w-4" />
          Interface completa do app de treino (Treino, Alunos e Biblioteca).
        </p>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void open()}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Reconectar
        </Button>
      </div>
      {src ? (
        <iframe
          title="Montagem de treinos"
          src={src}
          allow="clipboard-write; screen-wake-lock"
          className="min-h-0 w-full flex-1 border-0 bg-background"
        />
      ) : null}
    </div>
  );
}
