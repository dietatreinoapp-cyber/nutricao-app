import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ProfileTabs } from "@/components/ProfileTabs";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/profissional/perfil/avaliacao")({
  head: () => ({ meta: [{ title: "Avaliação física — Caio Correa" }, { name: "description", content: "Medidas, dobras cutâneas e fotos dos pacientes." }, { property: "og:title", content: "Avaliação física — Caio Correa" }, { property: "og:description", content: "Medidas, dobras cutâneas e fotos dos pacientes." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  validateSearch: (s: Record<string, unknown>): { patientId?: string } => (typeof s["patientId"] === "string" ? { patientId: s["patientId"] } : {}),
  component: ProAssessment,
});

function ProAssessment() {
  const { patientId } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const id = patientId ?? "";
  const setId = (v: string) => void navigate({ search: v ? { patientId: v } : {}, replace: true });
  const { data: patients = [], isLoading } = useQuery({
    queryKey: ["patients-all"],
    queryFn: async () => {
      const { data, error } = await supabase.from("patients").select("*").order("full_name");
      if (error) throw error;
      return data;
    },
  });
  const patient = patients.find((p) => p.id === id);
  return (
    <div className="space-y-6">
      <div className="max-w-sm">
        <Label>Paciente</Label>
        <select className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">{isLoading ? "Carregando..." : "Selecione um paciente"}</option>
          {patients.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
        </select>
      </div>
      {patient ? (
        <ProfileTabs key={patient.id} patient={patient} isProfessional />
      ) : <p className="text-muted-foreground">Selecione um paciente para ver o perfil.</p>}
    </div>
  );
}
