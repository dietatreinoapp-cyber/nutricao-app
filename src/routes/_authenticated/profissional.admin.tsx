import { createFileRoute, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CheckCircle2, AlertTriangle, Loader2, Shield } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { isPlatformOwnerEmail, isProtectedPlatformOwnerEmail } from "@/lib/platform-owner";
import {
  listApprovedProfessionals,
  setApprovedProfessionalActive,
  upsertApprovedProfessional,
  type ApprovedProfessionalRow,
} from "@/lib/platform-admin.functions";
import { PlatformPromptGenerator } from "@/components/PlatformPromptGenerator";
function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export const Route = createFileRoute("/_authenticated/profissional/admin")({
  beforeLoad: ({ context }) => {
    if (!isPlatformOwnerEmail(context.email)) {
      throw redirect({ to: "/profissional" });
    }
  },
  head: () => ({
    meta: [{ title: "Admin Plataforma — Caio Correa" }],
  }),
  component: PlatformAdminPage,
});

const listQueryKey = ["approved-professionals"] as const;

function PlatformAdminPage() {
  const queryClient = useQueryClient();
  const fetchList = useServerFn(listApprovedProfessionals);
  const authorize = useServerFn(upsertApprovedProfessional);
  const toggleActive = useServerFn(setApprovedProfessionalActive);

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: listQueryKey,
    queryFn: () => fetchList(),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: listQueryKey });

  const authorizeMutation = useMutation({
    mutationFn: () =>
      authorize({ data: { email, full_name: fullName || null, active: true } }),
    onSuccess: (result) => {
      setEmail("");
      setFullName("");
      void invalidate();
      if (result.trainingSync.ok) {
        toast.success("Profissional autorizado e sincronizado com o app de treino.");
      } else {
        toast.warning(result.trainingSync.warning ?? "Salvo na nutrição, mas a sincronização com o treino falhou.");
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleMutation = useMutation({
    mutationFn: (row: ApprovedProfessionalRow) =>
      toggleActive({ data: { email: row.email, active: !row.active } }),
    onSuccess: (result) => {
      void invalidate();
      const label = result.row.active ? "ativado" : "suspenso";
      if (result.trainingSync.ok) {
        toast.success(`Profissional ${label} e sincronizado com o app de treino.`);
      } else {
        toast.warning(result.trainingSync.warning ?? `Profissional ${label} na nutrição; falha ao sincronizar o treino.`);
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = data?.rows ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold">
          <Shield className="h-7 w-7 text-accent" aria-hidden />
          Admin Plataforma
        </h1>
        <p className="text-sm text-muted-foreground">
          Cadastre e gerencie nutricionistas/treinadores autorizados a usar o painel profissional e o app de treino.
        </p>
      </header>

      <PlatformPromptGenerator />

      <section className="rounded-xl border bg-card p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold">Autorizar novo profissional</h2>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!email.trim()) {
              toast.error("Informe o e-mail.");
              return;
            }
            authorizeMutation.mutate();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="pro-email">E-mail *</Label>
            <Input
              id="pro-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="profissional@email.com"
              autoComplete="off"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pro-name">Nome completo</Label>
            <Input
              id="pro-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Opcional"
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={authorizeMutation.isPending}>
              {authorizeMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Autorizar Profissional"
              )}
            </Button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border bg-card shadow-sm">
        <div className="border-b px-6 py-4">
          <h2 className="text-lg font-semibold">Profissionais cadastrados</h2>
        </div>
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            Carregando…
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>E-mail</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Conta</TableHead>
                <TableHead>Cadastro</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.email}>
                  <TableCell>{row.full_name || "—"}</TableCell>
                  <TableCell className="font-mono text-xs">{row.email}</TableCell>
                  <TableCell>
                    <Badge variant={row.active ? "default" : "secondary"}>
                      {row.active ? "Ativo" : "Suspenso"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {row.has_account ? (
                      <span className="inline-flex items-center gap-1 text-sm text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-4 w-4" aria-hidden />
                        Conta criada
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                        <AlertTriangle className="h-4 w-4" aria-hidden />
                        Aguardando 1º login
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {formatDate(row.created_at)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={
                        isProtectedPlatformOwnerEmail(row.email) ||
                        toggleMutation.isPending
                      }
                      onClick={() => toggleMutation.mutate(row)}
                    >
                      {row.active ? "Suspender" : "Ativar"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}