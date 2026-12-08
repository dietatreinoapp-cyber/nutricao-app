import { TRAINING_DIARY_URL } from "./partner-apps";
import { isPlatformOwnerEmail, normalizePlatformEmail } from "./platform-owner";

function trainingWebhookSecret(): string | null {
  return (
    process.env["NUTRITION_WEBHOOK_TOKEN"] ||
    process.env["WORKOUT_WEBHOOK_SECRET"] ||
    null
  );
}

export function assertPlatformOwner(email: string | null | undefined): void {
  if (!isPlatformOwnerEmail(email)) {
    throw new Error("Acesso exclusivo dos donos da plataforma.");
  }
}

export type TrainingProfessionalSyncResult = {
  ok: boolean;
  warning: string | null;
};

/** Propaga aprovação/revogação para o app de treino (falha não impede o save local). */
export async function syncTrainingProfessional(payload: {
  email: string;
  full_name: string | null;
  active: boolean;
}): Promise<TrainingProfessionalSyncResult> {
  const secret = trainingWebhookSecret();
  if (!secret) {
    return {
      ok: false,
      warning: "Integração com o app de treino não configurada (token ausente). O profissional foi salvo apenas na nutrição.",
    };
  }

  const base = (process.env["TRAINING_DIARY_URL"] || process.env["TRAINING_APP_URL"] || TRAINING_DIARY_URL).replace(/\/+$/, "");
  const url = `${base}/api/public/nutrition-professionals`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${secret}`,
      },
      body: JSON.stringify({
        email: normalizePlatformEmail(payload.email),
        full_name: payload.full_name,
        active: payload.active,
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error("training professional sync failed", res.status, text);
      return {
        ok: false,
        warning: `Profissional salvo na nutrição, mas o app de treino respondeu com erro (${res.status}). Tente sincronizar novamente mais tarde.`,
      };
    }

    return { ok: true, warning: null };
  } catch (error) {
    console.error("training professional sync unreachable", error);
    return {
      ok: false,
      warning: "Profissional salvo na nutrição, mas o app de treino não respondeu. Verifique a URL e tente novamente.",
    };
  }
}