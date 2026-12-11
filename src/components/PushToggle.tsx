import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ensurePushServiceWorker, pushSubscriptionPayload, PUSH_SW_SCOPE, vapidApplicationServerKey } from "@/lib/push-client";
import { getPushPublicKey, removePushSubscription, savePushSubscription } from "@/lib/push.functions";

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
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState(ios && !standalone ? "ios-install" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration(PUSH_SW_SCOPE);
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  const enable = async () => {
    setBusy(true);
    try {
      if ((await Notification.requestPermission()) !== "granted") { setState("denied"); return; }
      const reg = await ensurePushServiceWorker();
      const old = await reg.pushManager.getSubscription();
      if (old) await old.unsubscribe();
      const publicKey = await getKey();
      if (typeof publicKey !== "string" || !publicKey.trim()) throw new Error("Servidor de avisos indisponível.");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidApplicationServerKey(publicKey) });
      await save({ data: pushSubscriptionPayload(sub) });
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
      const reg = await navigator.serviceWorker.getRegistration(PUSH_SW_SCOPE);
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