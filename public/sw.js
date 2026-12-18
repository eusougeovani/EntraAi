/* =====================================================================
   EntraAí — Service Worker
   - Guarda o "casco" do app (HTML/CSS/JS/ícones) para abrir rápido e offline.
   - NÃO guarda dados: Firestore e login do Google sempre vão direto à rede.
   - Ao publicar uma nova versão dos arquivos, troque o número em CACHE.
   ===================================================================== */
const CACHE = "entraai-v17";

// Arquivos locais pré-carregados na instalação
const CASCA = [
  "./",
  "index.html",
  "style.css",
  "app.js",
  "config.js",
  "manifest.webmanifest",
  "logo.svg",
  "logo-512.png",
  "icon-192.png",
  "login-bg.jpg",
  "icon-maskable-512.png"
];

// Origens externas estáticas (bibliotecas via CDN) que podem ser guardadas
const CDNS = ["unpkg.com", "cdnjs.cloudflare.com", "www.gstatic.com"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CASCA)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((chaves) => Promise.all(chaves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const mesmaOrigem = url.origin === self.location.origin;
  if (!mesmaOrigem && !CDNS.includes(url.hostname)) return; // Firestore, Auth etc.: rede direta

  // Páginas: tenta a rede primeiro (pega versão nova) e cai no cache se estiver offline
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(() => caches.match("index.html")));
    return;
  }

  // Arquivos do próprio app: rede primeiro (versão nova assim que publicada); cache só se estiver offline
  if (mesmaOrigem) {
    e.respondWith(
      fetch(req).then((resp) => {
        if (resp && resp.ok) { const copia = resp.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
        return resp;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // Bibliotecas de CDN: responde do cache e atualiza em segundo plano
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const guardado = await cache.match(req);
      const rede = fetch(req).then((resp) => {
        if (resp && resp.ok) cache.put(req, resp.clone());
        return resp;
      }).catch(() => guardado);
      return guardado || rede;
    })
  );
});
