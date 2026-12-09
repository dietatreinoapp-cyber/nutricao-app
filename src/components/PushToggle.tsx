import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getPushPublicKey, removePushSubscription, savePushSubscription } from "@/lib/push.functions";

const toKey = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const swScope = "/";
type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

export function PushToggle({ onBusyChange }: { onBusyChange?: (busy: boolean) => void }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const getKey = useServerFn(getPushPublicKey);
  const save = useServerFn(savePushSubscription);
  const remove = useServerFn(removePushSubscription);

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  useEffect(() => {
    (async () => {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState(ios && !standalone ? "ios-install" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration(swScope);
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  const enable = async () => {
    setBusy(true);
    try {
      if ((await Notification.requestPermission()) !== "granted") { setState("denied"); return; }
      const reg = await navigator.serviceWorker.register("/push-sw.js", { scope: swScope });
      await navigator.serviceWorker.ready;
      const old = await reg.pushManager.getSubscription();
      if (old) await old.unsubscribe();
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(await getKey()) });
      const j = sub.toJSON();
      await save({ data: { endpoint: sub.endpoint, p256dh: j.keys?.["p256dh"] ?? "", auth: j.keys?.["auth"] ?? "" } });
      setState("on");
      toast.success("Notificações ativadas neste aparelho.");
    } catch (e) {
      console.error(e);
      toast.error("Não foi possível ativar as notificações.");
    } finally { setBusy(false); }
  };
  const disable = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration(swScope);
      const sub = await reg?.pushManager.getSubscription();
      if (sub) { await remove({ data: { endpoint: sub.endpoint } }); await sub.unsubscribe(); }
      setState("off");
    } finally { setBusy(false); }
  };

  if (state === "loading") return null;
  if (state === "ios-install") return <p className="text-muted-foreground">Para receber avisos no iPhone, toque em Compartilhar → “Adicionar à Tela de Início” e abra o app pelo ícone.</p>;
  if (state === "unsupported") return <p className="text-muted-foreground">Este navegador não aceita notificações.</p>;
  if (state === "denied") return <p className="text-muted-foreground">Notificações bloqueadas. Libere nas configurações do celular para este app.</p>;
  return (
    <div className="flex items-center justify-between gap-2">
      <span>Avisos no celular</span>
      {state === "on" ? <Button size="sm" variant="outline" disabled={busy} onClick={disable}>Desativar</Button> : <Button size="sm" disabled={busy} onClick={enable}>Ativar</Button>}
    </div>
  );
}
