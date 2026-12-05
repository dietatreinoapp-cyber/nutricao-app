import { supabase } from "@/integrations/supabase/client";

export type Role = "professional" | "student";

export async function getMyRole(): Promise<Role | null> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data } = await supabase.from("user_roles").select("role").eq("user_id", u.user.id);
  if (!data?.length) return null;
  return data.some((r) => r.role === "professional") ? "professional" : "student";
}

export const homeFor = (role: Role | null) => (role === "professional" ? "/profissional" : "/aluno");
