import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { ProfessionalTrainingBuilder } from "@/components/ProfessionalTrainingBuilder";
import { ProfessionalTrainingEmbed } from "@/components/ProfessionalTrainingEmbed";
import { patientsQuery } from "./profissional.index";

export const Route = createFileRoute("/_authenticated/profissional/treinos")({
  head: () => ({ meta: [
    { title: "Montagem de treinos — Caio Correa" },
    { name: "description", content: "Monte fichas de treino com exercícios, séries, repetições, cardio e auxílio de IA." },
    { property: "og:title", content: "Montagem de treinos — Caio Correa" },
    { property: "og:description", content: "Criação de treino, fichas e biblioteca de exercícios no ambiente profissional." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  validateSearch: (search: Record<string, unknown>) => ({ tab: typeof search["tab"] === "string" ? search["tab"] : "criacao" }),
  loader: ({ context }) => context.queryClient.ensureQueryData(patientsQuery),
  errorComponent: ({ reset }) => <div className="space-y-3"><p>Não foi possível carregar os pacientes.</p><Button onClick={reset}>Tentar novamente</Button></div>,
  notFoundComponent: () => <p>Montagem de treinos não encontrada.</p>,
  component: TrainingPage,
});

function TrainingPage() {
  const { data: patients } = useSuspenseQuery(patientsQuery);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const tab = ["criacao", "fichas", "biblioteca"].includes(search.tab) ? search.tab : "criacao";
  return <div className={`min-w-0 ${tab === "criacao" ? "space-y-3" : "space-y-6"}`}>
    <h1 className="font-display text-3xl font-bold">Montagem de treinos</h1>
    <Tabs value={tab} onValueChange={value => { void navigate({ to: ".", search: { tab: value }, replace: true }); }}>
      <TabsList className="flex h-auto flex-wrap justify-start gap-1">
        <TabsTrigger value="criacao">Criação de treino</TabsTrigger>
        <TabsTrigger value="fichas">Fichas de treino</TabsTrigger>
        <TabsTrigger value="biblioteca">Biblioteca de exercícios</TabsTrigger>
      </TabsList>
    </Tabs>
    {tab === "criacao" ? <ProfessionalTrainingEmbed /> : <ProfessionalTrainingBuilder patients={patients} tab={tab} />}
  </div>;
}