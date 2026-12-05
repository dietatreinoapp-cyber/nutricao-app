// Web Push (RFC 8291 aes128gcm + RFC 8292 VAPID) using only WebCrypto, so it runs on workerd.
import { p256 } from "@noble/curves/nist.js";

const enc = new TextEncoder();
export const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const concat = (...p: Uint8Array[]): Uint8Array<ArrayBuffer> => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };

/** VAPID key pair derived deterministically from the VAPID_SEED secret. */
export async function vapidKeys() {
  const seed = process.env["VAPID_SEED"];
  if (!seed) throw new Error("VAPID_SEED ausente");
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(seed)));
  const pub = new Uint8Array(p256.getPublicKey(d, false));
  return { d, pub, publicKey: b64u(pub) };
}

async function hkdf(salt: BufferSource, ikm: BufferSource, info: BufferSource, len: number) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}

async function vapidJwt(endpoint: string) {
  const { d, pub } = await vapidKeys();
  const key = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", d: b64u(d), x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33)), ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "mailto:contato@caiocorreagoulart.com.br" })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${head}.${body}`)));
  return `${head}.${body}.${b64u(sig)}`;
}

export type PushTarget = { endpoint: string; p256dh: string; auth: string };

/** Sends one encrypted push. Returns the HTTP status (404/410 = subscription gone). */
export async function sendWebPush(sub: PushTarget, payload: unknown): Promise<number> {
  const uaPub = unb64u(sub.p256dh);
  const authSecret = unb64u(sub.auth);
  const eph = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const asPub = new Uint8Array((await crypto.subtle.exportKey("raw", eph.publicKey)) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode("WebPush: info\0"), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, concat(enc.encode(JSON.stringify(payload)), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]);
  const body = concat(salt, rs, new Uint8Array([65]), asPub, cipher);
  const { publicKey } = await vapidKeys();
  const res = await fetch(sub.endpoint, { method: "POST", body, headers: { Authorization: `vapid t=${await vapidJwt(sub.endpoint)}, k=${publicKey}`, "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "normal" } });
  return res.status;
}

/** Pushes every visible notification not yet pushed. Idempotent; safe to call often. */
export async function dispatchPendingPushes() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const since = new Date(Date.now() - 2 * 86400_000).toISOString();
  const { data: pending, error } = await db.from("patient_notifications").select("id,patient_id,kind,title,message,week_date").is("pushed_at", null).is("resolved_at", null).is("read_at", null).lte("available_at", new Date().toISOString()).gte("available_at", since).limit(100);
  if (error) throw error;
  let sent = 0;
  for (const n of pending ?? []) {
    const { data: claimed } = await db.from("patient_notifications").update({ pushed_at: new Date().toISOString() }).eq("id", n.id).is("pushed_at", null).select("id");
    if (!claimed?.length) continue;
    const { data: subs } = await db.from("push_subscriptions").select("id,endpoint,p256dh,auth").eq("patient_id", n.patient_id);
    const url = n.kind === "checkin" && n.week_date ? `/aluno?checkin=${n.week_date}` : "/aluno";
    for (const s of subs ?? []) {
      try {
        const status = await sendWebPush(s, { title: n.title, body: n.message, url, tag: n.id });
        if (status === 404 || status === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
        else if (status < 300) sent++;
      } catch (e) { console.error("push falhou", e); }
    }
  }
  const { data: proPending } = await db.from("professional_notifications").select("id,professional_id,title,message").is("pushed_at", null).is("read_at", null).gte("created_at", since).limit(100);
  for (const n of proPending ?? []) {
    const { data: claimed } = await db.from("professional_notifications").update({ pushed_at: new Date().toISOString() }).eq("id", n.id).is("pushed_at", null).select("id");
    if (!claimed?.length) continue;
    const { data: subs } = await db.from("push_subscriptions").select("id,endpoint,p256dh,auth").eq("user_id", n.professional_id).is("patient_id", null);
    for (const s of subs ?? []) {
      try {
        const status = await sendWebPush(s, { title: n.title, body: n.message, url: "/profissional", tag: n.id });
        if (status === 404 || status === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
        else if (status < 300) sent++;
      } catch (e) { console.error("push falhou", e); }
    }
  }
  return { sent };
}
