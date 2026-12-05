import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isProfessionalTrainingRole } from "./training-builder";
import { signTrainingToken } from "./training-sso";

// Issues a short-lived signed token for the signed-in patient's own e-mail so the training app can open their sheet.
export const createTrainingLoginToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const secret = process.env["WORKOUT_WEBHOOK_SECRET"];
    const email = (context.claims as { email?: string }).email;
    if (!secret || !email) return { token: null as string | null };
    return { token: await signTrainingToken(email, secret) };
  });

/** SSO token for the professional to open the training app's trainer assembly embed. */
export const createTrainingTrainerLoginToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const secret = process.env["WORKOUT_WEBHOOK_SECRET"];
    const email = (context.claims as { email?: string }).email;
    if (!secret || !email) return { token: null as string | null };
    const { data: roles, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    if (error || !isProfessionalTrainingRole(roles ?? [])) return { token: null as string | null };
    return { token: await signTrainingToken(email, secret) };
  });
