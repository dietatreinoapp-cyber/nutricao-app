import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getPatientNotices = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: patient, error: patientError } = await context.supabase.from("patients").select("id").eq("user_id", context.userId).maybeSingle();
    if (patientError) throw patientError;
    if (!patient) return [];
    const { data, error } = await context.supabase.from("patient_notifications").select("id,kind,title,message,available_at,read_at,resolved_at,week_date,diet_id").eq("patient_id", patient.id).is("resolved_at", null).lte("available_at", new Date().toISOString()).order("available_at", { ascending: false }).limit(200);
    if (error) throw error;
    return data;
  });

export const readPatientNotice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("patient_notifications").update({ read_at: new Date().toISOString() }).eq("id", data.id);
    if (error) throw error;
  });

export const clearReadPatientNotices = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: patient, error: patientError } = await context.supabase.from("patients").select("id").eq("user_id", context.userId).maybeSingle();
    if (patientError) throw patientError;
    if (!patient) return { cleared: 0 };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = new Date().toISOString();
    const { data, error } = await supabaseAdmin
      .from("patient_notifications")
      .update({ resolved_at: now })
      .eq("patient_id", patient.id)
      .not("read_at", "is", null)
      .is("resolved_at", null)
      .select("id");
    if (error) throw error;
    return { cleared: data?.length ?? 0 };
  });

export const deferPatientCheckin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ patientId: z.string().uuid(), week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
  .handler(async ({ data, context }) => {
    const { data: patient, error } = await context.supabase.from("patients").select("id").eq("id", data.patientId).eq("user_id", context.userId).maybeSingle();
    if (error || !patient) throw new Error("Você não pode adiar este check-in.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: rpcError } = await supabaseAdmin.rpc("defer_weekly_checkin", { _patient_id: patient.id, _week_date: data.week });
    if (rpcError) throw rpcError;
  });

export const publishPatientDiet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ dietId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: professional } = await context.supabase.from("user_roles").select("id").eq("user_id", context.userId).eq("role", "professional").maybeSingle();
    if (!professional) throw new Error("Acesso exclusivo do profissional.");
    const { data: diet, error } = await context.supabase.from("diets").update({ published_at: new Date().toISOString(), is_active: true }).eq("id", data.dietId).eq("professional_id", context.userId).select("id").single();
    if (error || !diet) throw new Error("Não foi possível publicar esta dieta.");
    return diet;
  });