// Browser-safe signed login tokens shared with the training app (Nimble Supa Flow).
// Format: base64url(JSON payload) + "." + base64url(HMAC-SHA256(payload, shared secret)).
export type TrainingSsoPayload = { email: string; exp: number; nonce: string };

const enc = new TextEncoder();
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

export const TRAINING_SSO_TTL_SECONDS = 120;

export async function signTrainingToken(email: string, secret: string, nowMs = Date.now()) {
  const payload: TrainingSsoPayload = { email: email.trim().toLowerCase(), exp: Math.floor(nowMs / 1000) + TRAINING_SSO_TTL_SECONDS, nonce: crypto.randomUUID() };
  const body = b64url(enc.encode(JSON.stringify(payload)));
  return `${body}.${b64url(await hmac(secret, body))}`;
}

export async function verifyTrainingToken(token: string, secret: string, nowMs = Date.now()): Promise<TrainingSsoPayload | null> {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = b64url(await hmac(secret, body));
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff) return null;
  try {
    const p = JSON.parse(new TextDecoder().decode(fromB64url(body))) as TrainingSsoPayload;
    if (typeof p.email !== "string" || typeof p.exp !== "number" || p.exp * 1000 < nowMs) return null;
    return p;
  } catch { return null; }
}
