/*
 * Service worker da Central Arena (escrito à mão, sem bibliotecas).
 * - Abre offline: guarda a casca do app e os arquivos de /assets.
 * - Leitura offline: guarda a última resposta das consultas (GET /api/…) por até 24 h.
 *   Ações (aprovar, editar…) nunca ficam numa fila offline: precisam de internet.
 * - Notificações (Web Push): só contagens; tocar abre a tela certa.
 */
const VERSAO = "arena-v2";
const CASCA = `${VERSAO}-casca`;
const DADOS = "arena-dados";
const VALIDADE_DADOS_MS = 24 * 3600 * 1000;
const ARQUIVOS_CASCA = ["/", "/manifest.webmanifest", "/icone-192.png", "/icone-512.png", "/logo-256.jpg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CASCA).then((c) => c.addAll(ARQUIVOS_CASCA)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CASCA && k !== DADOS && !k.startsWith(`${VERSAO}-`)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("message", (e) => {
  if (e.data === "limpar-dados") e.waitUntil(caches.delete(DADOS));
});

const semCache = (url) => url.pathname.startsWith("/api/tempo-real") || url.pathname.startsWith("/api/auth") || url.pathname.startsWith("/api/push") || url.pathname.startsWith("/api/conteudo/arquivos");

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/api/")) {
    if (semCache(url)) return;
    e.respondWith((async () => {
      try {
        const r = await fetch(req);
        if (r.ok) {
          const c = await caches.open(DADOS);
          const h = new Headers(r.headers);
          h.set("x-arena-guardado-em", String(Date.now()));
          c.put(req, new Response(await r.clone().blob(), { status: r.status, headers: h }));
        }
        return r;
      } catch (erro) {
        const guardado = await caches.match(req, { cacheName: DADOS });
        const em = Number(guardado?.headers.get("x-arena-guardado-em") || 0);
        if (guardado && Date.now() - em < VALIDADE_DADOS_MS) return guardado;
        throw erro;
      }
    })());
    return;
  }

  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(async () => (await caches.match("/", { cacheName: CASCA })) || Response.error()));
    return;
  }

  if (!url.pathname.startsWith("/assets/")) {
    // imagens e ícones da pasta pública: usa a cópia e atualiza por trás
    e.respondWith((async () => {
      const c = await caches.open(CASCA);
      const guardado = await c.match(req);
      const rede = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => guardado || Response.error());
      return guardado || rede;
    })());
    return;
  }

  {
    // nomes com hash: o mesmo nome é sempre o mesmo arquivo
    e.respondWith((async () => {
      const c = await caches.open(CASCA);
      const guardado = await c.match(req);
      if (guardado) return guardado;
      const r = await fetch(req);
      if (r.ok) c.put(req, r.clone());
      return r;
    })());
  }
});

self.addEventListener("push", (e) => {
  let d = { titulo: "Central Arena", corpo: "", link: "/", tag: "arena" };
  try { d = { ...d, ...e.data.json() }; } catch { /* corpo vazio */ }
  e.waitUntil(self.registration.showNotification(d.titulo, { body: d.corpo, icon: "/icone-192.png", badge: "/icone-192.png", tag: d.tag, data: { link: d.link }, lang: "pt-BR" }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const link = e.notification.data?.link || "/";
  e.waitUntil((async () => {
    const abertas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of abertas) { if ("focus" in c) { await c.navigate(link).catch(() => undefined); return c.focus(); } }
    return self.clients.openWindow(link);
  })());
});
