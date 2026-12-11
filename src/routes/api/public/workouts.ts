import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { billableMinutes, importedWorkoutMetFromSession, workoutKcal } from "@/lib/diary";

const Item = z.object({
  activity: z.string().trim().min(1).max(100),
  minutes: z.number().positive().max(1440),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  met: z.number().positive().max(30).optional(),
  external_id: z.string().max(200).optional(),
  // Relatório detalhado exibido no Histórico do paciente.
  details: z
    .object({
      kind: z.enum(["cardio", "strength"]).optional(),
      title: z.string().trim().max(100).optional(),
      distance_km: z.number().nonnegative().max(1000).nullable().optional(),
      pace: z.string().trim().max(40).nullable().optional(),
      note: z.string().trim().max(1000).nullable().optional(),
      exercises: z
        .array(
          z.object({
            name: z.string().trim().min(1).max(120),
            group: z.string().trim().max(60).nullable().optional(),
            sets: z
              .array(
                z.object({
                  kg: z.number().min(0).max(2000).nullable().optional(),
                  reps: z.number().int().min(0).max(1000).nullable().optional(),
                }),
              )
              .max(30),
          }),
        )
        .max(60)
        .optional(),
    })
    .optional(),
});
const Single = Item.extend({ email: z.string().trim().email().max(255) });
// Bulk history sync: the whole "Histórico" of the training app, one entry per session.
const Bulk = z.object({
  email: z.string().trim().email().max(255),
  sessions: z.array(Item).max(2000),
});

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export const Route = createFileRoute("/api/public/workouts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["WORKOUT_WEBHOOK_SECRET"];
        const auth = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
        if (!secret || !safeEqual(auth, secret))
          return new Response("Unauthorized", { status: 401 });
        const raw = await request.json().catch(() => null);
        const bulk = Bulk.safeParse(raw);
        const single = bulk.success ? null : Single.safeParse(raw);
        if (!bulk.success && !single?.success)
          return Response.json({ error: "invalid body" }, { status: 400 });
        const payload = bulk.success
          ? bulk.data
          : single?.success
            ? { email: single.data.email, sessions: [single.data] }
            : null;
        if (!payload) return Response.json({ error: "invalid body" }, { status: 400 });
        const { email, sessions: items } = payload;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: patient } = await supabaseAdmin
          .from("patients")
          .select("id, weight_kg")
          .ilike("email", email)
          .limit(1)
          .maybeSingle();
        if (!patient) return Response.json({ error: "patient not found" }, { status: 404 });
        const { data: weights } = await supabaseAdmin
          .from("weight_logs")
          .select("weight_kg, logged_on")
          .eq("patient_id", patient.id)
          .order("logged_on", { ascending: true });
        const weightOn = (date: string) => {
          let w = Number(patient.weight_kg) || 0;
          for (const r of weights ?? []) {
            if (r.logged_on <= date) w = Number(r.weight_kg);
            else break;
          }
          if (!w && weights?.length) w = Number(weights[weights.length - 1]!.weight_kg);
          return w;
        };

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const table = () => (supabaseAdmin as any).from("workout_logs");
        let saved = 0,
          skipped = 0;
        for (const b of items) {
          const met = importedWorkoutMetFromSession(b.activity, b.met, b.details);
          const weight = weightOn(b.date);
          if (!met || !weight) {
            skipped++;
            continue;
          }
          const row = {
            patient_id: patient.id,
            log_date: b.date,
            activity: b.activity,
            met,
            minutes: b.minutes,
            weight_kg: weight,
            kcal: Math.round(workoutKcal(met, weight, billableMinutes(b.activity, b.minutes))),
            source: "treino_app",
            external_id: b.external_id ?? null,
            details: b.details ?? null,
          };
          if (b.external_id)
            await table()
              .delete()
              .eq("patient_id", patient.id)
              .eq("source", "treino_app")
              .eq("external_id", b.external_id);
          const { error } = await table().insert(row);
          if (error) skipped++;
          else saved++;
        }
        if (!saved && items.length)
          return Response.json({ error: "nothing saved", skipped }, { status: 422 });
        return Response.json({ ok: true, saved, skipped });
      },
    },
  },
});
