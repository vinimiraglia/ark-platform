// Service Worker Ark — cache para visitas repetidas (performance).
// Páginas HTML: rede primeiro (sempre a versão mais nova), cache só se estiver offline.
// Demais arquivos do próprio site (JS, CSS, JSON, imagens): responde do cache e atualiza em segundo plano.
// As APIs (/api/) e arquivos de outros domínios nunca passam por aqui.
const CACHE_NAME = 'ark-v25-perf-1';
const CORE_ASSETS = ['manifest.webmanifest'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

function putInCache(request, response) {
  if (response && response.status === 200 && response.type === 'basic') {
    const copy = response.clone();
    caches.open(CACHE_NAME).then(c => c.put(request, copy)).catch(() => {});
  }
  return response;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return;

  const isPage = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  if (isPage) {
    event.respondWith(
      fetch(req).then(resp => putInCache(req, resp)).catch(() => caches.match(req))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(cached => {
      const network = fetch(req).then(resp => putInCache(req, resp)).catch(() => cached);
      return cached || network;
    })
  );
});
