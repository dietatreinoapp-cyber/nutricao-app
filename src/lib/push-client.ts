/** Browser helpers for Web Push subscription (service worker + key material). */

export const PUSH_SW_URL = "/push-sw.js";
export const PUSH_SW_SCOPE = "/";

export function vapidApplicationServerKey(publicKeyB64u: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(
    atob(publicKeyB64u.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((publicKeyB64u.length + 3) % 4)),
    (c) => c.charCodeAt(0),
  );
}

function pushSwScriptUrl(reg: ServiceWorkerRegistration): string {
  return reg.active?.scriptURL ?? reg.installing?.scriptURL ?? reg.waiting?.scriptURL ?? "";
}

function isPushServiceWorker(reg: ServiceWorkerRegistration): boolean {
  return pushSwScriptUrl(reg).includes("push-sw.js");
}

function keyToBase64Url(key: ArrayBuffer | null): string {
  if (!key) return "";
  const bytes = new Uint8Array(key);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function pushSubscriptionPayload(sub: PushSubscription): { endpoint: string; p256dh: string; auth: string } {
  const j = sub.toJSON();
  return {
    endpoint: sub.endpoint,
    p256dh: j.keys?.p256dh ?? keyToBase64Url(sub.getKey("p256dh")),
    auth: j.keys?.auth ?? keyToBase64Url(sub.getKey("auth")),
  };
}

let ensurePushServiceWorkerInflight: Promise<ServiceWorkerRegistration> | null = null;

async function waitForActivePushServiceWorker(
  reg: ServiceWorkerRegistration,
  timeoutMs = 20_000,
): Promise<ServiceWorkerRegistration> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await navigator.serviceWorker.ready;
    if (reg.active && isPushServiceWorker(reg)) return reg;
    const worker = reg.installing ?? reg.waiting;
    if (worker?.state === "redundant") break;
    await new Promise((resolve) => window.setTimeout(resolve, 50));
  }
  if (reg.active && isPushServiceWorker(reg)) return reg;
  throw new Error("Tempo esgotado ao preparar avisos no celular.");
}

/** Registers push-sw.js at site scope and waits until that worker is active. */
async function ensurePushServiceWorkerOnce(): Promise<ServiceWorkerRegistration> {
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(
    regs
      .filter((r) => (r.scope.endsWith("/") || r.scope.endsWith(PUSH_SW_SCOPE)) && !isPushServiceWorker(r))
      .map((r) => r.unregister()),
  );

  let reg = await navigator.serviceWorker.getRegistration(PUSH_SW_SCOPE);
  if (reg?.active && isPushServiceWorker(reg)) return reg;

  reg = await navigator.serviceWorker.register(PUSH_SW_URL, { scope: PUSH_SW_SCOPE, updateViaCache: "none" });
  void reg.update();
  return waitForActivePushServiceWorker(reg);
}

/** Single-flight registration (Diário preload + botão Ativar não correm em paralelo). */
export async function ensurePushServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (!ensurePushServiceWorkerInflight) {
    ensurePushServiceWorkerInflight = ensurePushServiceWorkerOnce().finally(() => {
      ensurePushServiceWorkerInflight = null;
    });
  }
  return ensurePushServiceWorkerInflight;
}

/** Safe no-op preload so the first “Ativar” tap is faster (Diário mount). */
export function warmPushServiceWorker(): void {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  void ensurePushServiceWorker().catch(() => undefined);
}