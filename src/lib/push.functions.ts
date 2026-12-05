import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getPushPublicKey = createServerFn({ method: "GET" }).handler(async () => {
  const { vapidKeys } = await import("@/lib/web-push.server");
  return (await vapidKeys()).publicKey;
});

export const savePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ endpoint: z.string().url().max(1000), p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }))
  .handler(async ({ data, context }) => {
    const { data: patient } = await context.supabase.from("patients").select("id").eq("user_id", context.userId).maybeSingle();
    if (!patient) {
      const { data: isPro } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "professional" });
      if (!isPro) throw new Error("Não foi possível ativar notificações para esta conta.");
    }
    const { error } = await (context.supabase as any).from("push_subscriptions").upsert({ ...data, patient_id: patient?.id ?? null, user_id: context.userId }, { onConflict: "endpoint" });
    if (error) throw error;
  });

export const removePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ endpoint: z.string().url().max(1000) }))
  .handler(async ({ data, context }) => {
    await (context.supabase as any).from("push_subscriptions").delete().eq("endpoint", data.endpoint).eq("user_id", context.userId);
  });
