import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertPlatformOwner, syncTrainingProfessional } from "./platform-admin.server";
import { isProtectedPlatformOwnerEmail, normalizePlatformEmail } from "./platform-owner";

const upsertSchema = z.object({
  email: z.string().trim().email().max(255),
  full_name: z.string().trim().max(200).optional().nullable(),
  active: z.boolean().optional(),
});

export type ApprovedProfessionalRow = {
  email: string;
  full_name: string | null;
  active: boolean;
  invited_by: string | null;
  created_at: string;
  updated_at: string;
  has_account: boolean;
};

function ownerEmailFromClaims(claims: unknown): string | null {
  return (claims as { email?: string }).email ?? null;
}

export const listApprovedProfessionals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ rows: ApprovedProfessionalRow[] }> => {
    const ownerEmail = ownerEmailFromClaims(context.claims);
    assertPlatformOwner(ownerEmail);

    const { data, error } = await context.supabase
      .from("approved_professionals")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) throw error;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profiles, error: profilesError } = await supabaseAdmin.from("profiles").select("email");
    if (profilesError) throw profilesError;

    const accountEmails = new Set(
      (profiles ?? [])
        .map((p) => normalizePlatformEmail(p.email))
        .filter(Boolean),
    );

    const rows: ApprovedProfessionalRow[] = (data ?? []).map((row) => ({
      ...row,
      has_account: accountEmails.has(normalizePlatformEmail(row.email)),
    }));

    return { rows };
  });

export const upsertApprovedProfessional = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => upsertSchema.parse(input))
  .handler(async ({ data, context }) => {
    const ownerEmail = ownerEmailFromClaims(context.claims);
    assertPlatformOwner(ownerEmail);

    const email = normalizePlatformEmail(data.email);
    const active = data.active ?? true;

    if (!active && isProtectedPlatformOwnerEmail(email)) {
      throw new Error("Os donos da plataforma não podem ser suspensos.");
    }

    const { data: row, error } = await context.supabase
      .from("approved_professionals")
      .upsert(
        {
          email,
          full_name: data.full_name?.trim() || null,
          active,
          invited_by: context.userId,
        },
        { onConflict: "email" },
      )
      .select("*")
      .single();
    if (error) throw error;

    const { error: syncError } = await context.supabase.rpc("sync_professional_role", {
      _email: email,
      _active: active,
    });
    if (syncError) throw syncError;

    const trainingSync = await syncTrainingProfessional({
      email,
      full_name: row.full_name,
      active,
    });

    return { row, trainingSync };
  });

export const setApprovedProfessionalActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ email: z.string().trim().email(), active: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const ownerEmail = ownerEmailFromClaims(context.claims);
    assertPlatformOwner(ownerEmail);

    const email = normalizePlatformEmail(data.email);
    if (!data.active && isProtectedPlatformOwnerEmail(email)) {
      throw new Error("Os donos da plataforma não podem ser suspensos.");
    }

    const { data: row, error } = await context.supabase
      .from("approved_professionals")
      .update({ active: data.active })
      .eq("email", email)
      .select("*")
      .single();
    if (error) throw error;

    const { error: syncError } = await context.supabase.rpc("sync_professional_role", {
      _email: email,
      _active: data.active,
    });
    if (syncError) throw syncError;

    const trainingSync = await syncTrainingProfessional({
      email,
      full_name: row.full_name,
      active: data.active,
    });

    return { row, trainingSync };
  });