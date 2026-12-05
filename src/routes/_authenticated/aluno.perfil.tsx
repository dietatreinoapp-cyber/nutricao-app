import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ProfileTabs } from "@/components/ProfileTabs";

export const Route = createFileRoute("/_authenticated/aluno/perfil")({
  head: () => ({ meta: [{ title: "Perfil — Caio Correa" }, { name: "description", content: "Seu perfil e avaliação física." }, { property: "og:title", content: "Perfil — Caio Correa" }, { property: "og:description", content: "Seu perfil e avaliação física." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Profile,
});

function Profile() {
  const { data: patient, isLoading } = useQuery({
    queryKey: ["my-patient"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data } = await supabase.from("patients").select("*").eq("user_id", u.user!.id).maybeSingle();
      return data;
    },
  });
  if (isLoading) return <p className="text-muted-foreground">Carregando...</p>;
  if (!patient) return <p className="text-muted-foreground">Seu cadastro de paciente ainda não foi vinculado à sua conta.</p>;
  return (
    <div className="space-y-4">
      <ProfileTabs patient={patient} isProfessional={false} />
    </div>
  );
}
