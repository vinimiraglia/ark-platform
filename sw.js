// Service Worker PWA — Cache offline de assets e GeoJSONs da Vila Assunção 3D
const CACHE_NAME = 'vila-assuncao-3d-v3';
const CORE_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/edificacoes_3d.geojson',
  '/comercios_ativos.geojson',
  '/atratores_mobilidade.geojson'
];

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

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  event.respondWith(
    caches.match(event.request).then(cached => {
      const netFetch = fetch(event.request).then(resp => {
        if (resp && resp.status === 200 && url.origin === self.location.origin) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
        }
        return resp;
      }).catch(() => cached);
      return cached || netFetch;
    })
  );
});
