import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type PhotoFood = { name: string; grams: number; food: { id: string; name: string; kcal: number; carbs: number; protein: number; fat: number; fiber: number } | null };

const schema = z.object({
  items: z.array(z.object({ name: z.string(), search_term: z.string(), grams: z.number() })),
});

type GeminiPart = { text: string } | { inline_data: { mime_type: string; data: string } };
type Ctx = { supabase: { from: (t: "foods") => any } };

async function analyzeWithGemini(parts: GeminiPart[], instruction: string, ctx: Ctx, kind: string): Promise<{ items: PhotoFood[]; error?: string }> {
    const apiKey = process.env["GEMINI_API_KEY"];
    if (!apiKey) return { items: [], error: "Serviço de análise não configurado." };
    let parsed: z.infer<typeof schema>;
    try {
      const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
        signal: AbortSignal.timeout(25_000),
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: instruction }] },
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: {
              type: "OBJECT",
              properties: { items: { type: "ARRAY", items: { type: "OBJECT", properties: { name: { type: "STRING" }, search_term: { type: "STRING" }, grams: { type: "NUMBER" } }, required: ["name", "search_term", "grams"] } } },
              required: ["items"],
            },
          },
        }),
      });
      if (!res.ok) {
        console.error(`analyze ${kind} gemini`, res.status, await res.text());
        if (res.status === 429 || res.status === 503) return { items: [], error: "Limite de análises atingido. Tente novamente em instantes." };
        return { items: [], error: `Não foi possível analisar ${kind}.` };
      }
      const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
      parsed = schema.parse(JSON.parse(text || '{"items":[]}'));
    } catch (e) {
      console.error(`analyze ${kind}`, e);
      if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) return { items: [], error: "A análise demorou demais. Tente novamente." };
      return { items: [], error: `Não foi possível analisar ${kind}.` };
    }
    const items: PhotoFood[] = [];
    for (const it of (parsed.items ?? []).slice(0, 12)) {
      const grams = Math.max(1, Math.round(Number(it.grams) || 100));
      const words = (it.search_term || it.name).split(/[,\s]+/).filter((w) => w.length > 2).slice(0, 3);
      let food: PhotoFood["food"] = null;
      for (let n = words.length; n > 0 && !food; n--) {
        let q = ctx.supabase.from("foods").select("id,name,kcal,carbs,protein,fat,fiber");
        for (const w of words.slice(0, n)) q = q.ilike("name", `%${w}%`);
        const { data: rows } = await q.order("name").limit(1);
        if (rows?.[0]) food = rows[0] as PhotoFood["food"];
      }
      items.push({ name: it.name, grams, food });
    }
    return { items };
}

const TACO_HINT = "'name' em português do Brasil. 'search_term' é o nome curto do alimento como aparece na tabela TACO (ex.: 'Arroz, tipo 1, cozido', 'Frango, peito, sem pele, grelhado', 'Feijão, carioca, cozido').";

// Analyzes a meal photo in memory (never stored) and matches items to the food dictionary.
export const analyzeMealPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { image: string }) => {
    const image = String(d?.image ?? "");
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(image) || image.length > 3_000_000) throw new Error("Imagem inválida");
    return { image };
  })
  .handler(async ({ data, context }) => {
    const [meta = "", b64 = ""] = data.image.split(",", 2);
    const mimeType = meta.slice(5, meta.indexOf(";"));
    return analyzeWithGemini(
      [{ text: "Analise esta refeição." }, { inline_data: { mime_type: mimeType, data: b64 } }],
      `Você é nutricionista. Identifique cada alimento visível na foto da refeição e estime a quantidade em gramas (porção pronta para consumo). ${TACO_HINT} Se não houver comida, retorne lista vazia.`,
      context as unknown as Ctx, "a foto");
  });

// Analyzes a spoken meal description in memory (audio never stored) and matches items to the food dictionary.
export const analyzeMealAudio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { audio: string }) => {
    const audio = String(d?.audio ?? "");
    if (!/^data:audio\/[a-z0-9.+-]+(;[^,]*)?;base64,/i.test(audio) || audio.length > 4_000_000) throw new Error("Áudio inválido");
    return { audio };
  })
  .handler(async ({ data, context }) => {
    const [meta = "", b64 = ""] = data.audio.split(",", 2);
    const mimeType = meta.slice(5).split(";")[0] || "audio/webm";
    return analyzeWithGemini(
      [{ text: "Extraia os alimentos desta fala sobre uma refeição." }, { inline_data: { mime_type: mimeType, data: b64 } }],
      `Você é nutricionista. O paciente descreve em áudio, em português do Brasil, o que comeu. Liste cada alimento citado com a quantidade em gramas. Use a quantidade falada; converta medidas caseiras (colher de sopa, concha, fatia, unidade, xícara, filé médio etc.) em gramas usando porções brasileiras típicas; se não houver quantidade, estime uma porção usual. ${TACO_HINT} Se a fala não mencionar alimentos, retorne lista vazia.`,
      context as unknown as Ctx, "o áudio");
  });
