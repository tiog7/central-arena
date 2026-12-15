import { useEffect, useState } from "react";
import { api } from "./api";

/**
 * App instalável, offline e notificações. O service worker só entra no app publicado
 * (no modo de desenvolvimento ele atrapalharia a recarga dos arquivos).
 */

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let pedidoInstalar: EventoInstalar | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

export function iniciarPwa() {
  if (typeof window === "undefined") return;
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); pedidoInstalar = e as EventoInstalar; avisar(); });
  addEventListener("appinstalled", () => { pedidoInstalar = null; avisar(); });
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    addEventListener("load", () => { navigator.serviceWorker.register("/sw.js").catch(() => undefined); });
  }
}

const instalado = () => typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
const ehIphone = () => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);

/** Estado do botão "Instalar o app". */
export function useInstalar() {
  const [, setN] = useState(0);
  useEffect(() => { const f = () => setN((n) => n + 1); ouvintes.add(f); return () => { ouvintes.delete(f); }; }, []);
  return {
    instalado: instalado(),
    podeInstalar: !!pedidoInstalar,
    dicaIphone: !instalado() && !pedidoInstalar && ehIphone(),
    instalar: async () => { const p = pedidoInstalar; if (!p) return; await p.prompt(); await p.userChoice.catch(() => undefined); pedidoInstalar = null; avisar(); },
  };
}

/** Sem internet? O app segue abrindo com a última cópia dos dados. */
export function useOnline() {
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine !== false);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    addEventListener("online", on); addEventListener("offline", off);
    return () => { removeEventListener("online", on); removeEventListener("offline", off); };
  }, []);
  return online;
}

/** Ao sair da conta, apaga a cópia offline dos dados deste aparelho. */
export async function limparDadosOffline() {
  try {
    navigator.serviceWorker?.controller?.postMessage("limpar-dados");
    if (typeof caches !== "undefined") await caches.delete("arena-dados");
  } catch { /* sem suporte */ }
}

const base64ParaBytes = (b64: string) => {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

export type SituacaoPush = "sem-suporte" | "sem-servidor" | "bloqueado" | "desligado" | "ligado";

export async function situacaoPush(): Promise<SituacaoPush> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window) || typeof Notification === "undefined") return "sem-suporte";
  const { chave } = await api<{ chave: string | null }>("/push/chave").catch(() => ({ chave: null }));
  if (!chave) return "sem-servidor";
  if (Notification.permission === "denied") return "bloqueado";
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ? "ligado" : "desligado";
}

export async function ligarPush(): Promise<SituacaoPush> {
  const { chave } = await api<{ chave: string | null }>("/push/chave");
  if (!chave) return "sem-servidor";
  if ((await Notification.requestPermission()) !== "granted") return "bloqueado";
  const reg = await navigator.serviceWorker.ready;
  const insc = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ParaBytes(chave) });
  await api("/push/inscricao", { metodo: "POST", corpo: insc.toJSON() });
  return "ligado";
}

export async function desligarPush(): Promise<SituacaoPush> {
  const reg = await navigator.serviceWorker.getRegistration();
  const insc = await reg?.pushManager.getSubscription();
  if (insc) {
    await api("/push/inscricao", { metodo: "DELETE", corpo: { endpoint: insc.endpoint } }).catch(() => undefined);
    await insc.unsubscribe();
  }
  return "desligado";
}
