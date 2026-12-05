import { TRAINING_DIARY_URL } from "./partner-apps";
import { signTrainingToken } from "./training-sso";

const ENDPOINT = `${TRAINING_DIARY_URL}/api/public/nutrition-training`;

// Each call uses a fresh single-use token signed for the verified professional's own e-mail.
export async function callTrainingApp<T>(email: string, body: Record<string, unknown>): Promise<{ data: T | null; error: string | null }> {
  const secret = process.env["WORKOUT_WEBHOOK_SECRET"];
  if (!secret) return { data: null, error: "Integração com o app de treino não configurada." };
  try {
    const token = await signTrainingToken(email, secret);
    const res = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, ...body }) });
    const json = await res.json().catch(() => null) as (T & { error?: string }) | null;
    if (!res.ok || !json) {
      console.error("training app request failed", res.status, json?.error);
      if (res.status === 404) return { data: null, error: "Paciente sem cadastro no app de treino." };
      if (res.status === 403) return { data: null, error: "O app de treino recusou o acesso. Confira se sua conta é treinador lá." };
      return { data: null, error: "O app de treino não respondeu. Tente novamente." };
    }
    return { data: json, error: null };
  } catch (error) {
    console.error("training app unreachable", error);
    return { data: null, error: "O app de treino não respondeu. Tente novamente." };
  }
}
