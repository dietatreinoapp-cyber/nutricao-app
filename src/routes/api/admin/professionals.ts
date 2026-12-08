import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { assertPlatformOwner, syncTrainingProfessional } from "@/lib/platform-admin.server";
import { isProtectedPlatformOwnerEmail, normalizePlatformEmail } from "@/lib/platform-owner";

const Body = z.object({
  email: z.string().trim().email().max(255),
  full_name: z.string().trim().max(200).optional().nullable(),
  active: z.boolean().optional(),
});

async function userClientFromRequest(request: Request) {
  const SUPABASE_URL = process.env["SUPABASE_URL"];
  const SUPABASE_PUBLISHABLE_KEY = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    return { error: new Response("Supabase não configurado.", { status: 500 }) };
  }

  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return { error: new Response("Não autorizado.", { status: 401 }) };
  }
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token || token.split(".").length !== 3) {
    return { error: new Response("Não autorizado.", { status: 401 }) };
  }

  const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getClaims(token);
  if (error || !data?.claims?.sub) {
    return { error: new Response("Não autorizado.", { status: 401 }) };
  }

  return {
    supabase,
    userId: data.claims.sub as string,
    email: (data.claims as { email?: string }).email ?? null,
  };
}

export const Route = createFileRoute("/api/admin/professionals")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let json: unknown;
        try {
          json = await request.json();
        } catch {
          return new Response("Corpo inválido.", { status: 400 });
        }

        const parsed = Body.safeParse(json);
        if (!parsed.success) return new Response("Dados inválidos.", { status: 400 });

        const auth = await userClientFromRequest(request);
        if ("error" in auth && auth.error) return auth.error;

        try {
          assertPlatformOwner(auth.email);
        } catch {
          return new Response("Acesso negado.", { status: 403 });
        }

        const email = normalizePlatformEmail(parsed.data.email);
        const active = parsed.data.active ?? true;
        if (!active && isProtectedPlatformOwnerEmail(email)) {
          return new Response("Os donos da plataforma não podem ser suspensos.", { status: 400 });
        }

        const { data: row, error } = await auth.supabase!
          .from("approved_professionals")
          .upsert(
            {
              email,
              full_name: parsed.data.full_name?.trim() || null,
              active,
              invited_by: auth.userId!,
            },
            { onConflict: "email" },
          )
          .select("*")
          .single();
        if (error) {
          console.error("approved_professionals upsert failed", error);
          return new Response("Não foi possível salvar o profissional.", { status: 500 });
        }

        const { error: syncError } = await auth.supabase!.rpc("sync_professional_role", {
          _email: email,
          _active: active,
        });
        if (syncError) {
          console.error("sync_professional_role failed", syncError);
          return new Response("Profissional salvo, mas a sincronização de papel falhou.", { status: 500 });
        }

        const trainingSync = await syncTrainingProfessional({
          email,
          full_name: row.full_name,
          active,
        });

        return Response.json({ row, trainingSync });
      },
    },
  },
});