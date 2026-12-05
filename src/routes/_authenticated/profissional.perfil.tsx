import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { Ruler } from "lucide-react";

export const Route = createFileRoute("/_authenticated/profissional/perfil")({
  head: () => ({ meta: [{ title: "Perfil do Aluno — Caio Correa" }, { name: "description", content: "Perfil do paciente: avaliação física, medidas e fotos." }, { property: "og:title", content: "Perfil do Aluno — Caio Correa" }, { property: "og:description", content: "Perfil do paciente: avaliação física, medidas e fotos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: PerfilLayout,
});

const tabs = [
  { to: "/profissional/perfil/avaliacao", label: "Perfil do paciente", icon: Ruler },
] as const;

function PerfilLayout() {
  const { pathname } = useLocation();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold">Perfil do Aluno</h1>
        <p className="text-sm text-muted-foreground">Informações e avaliações do paciente.</p>
      </div>
      <div className="flex gap-1 border-b">
        {tabs.map((tab) => {
          const active = pathname.startsWith(tab.to);
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={
                "flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition-colors " +
                (active
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground")
              }
            >
              <tab.icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
      <Outlet />
    </div>
  );
}
