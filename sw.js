const CACHE_NAME = 'turbo-kacis-offline-v11';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon.svg',
  './css/style.css?v=11',
  './js/constants.js?v=11',
  './js/audio.js?v=11',
  './js/levels.js?v=11',
  './js/joystick.js?v=11',
  './js/entities.js?v=11',
  './js/renderer.js?v=11',
  './js/game.js?v=11'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // For same-origin app assets: Network-first with automatic offline cache fallback!
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: false }).then((hit) => {
            if (hit) return hit;
            return caches.match(req, { ignoreSearch: true }).then((looseHit) => {
              if (looseHit) return looseHit;
              if (req.mode === 'navigate') return caches.match('./index.html');
              return new Response('', { status: 503 });
            });
          })
        )
    );
    return;
  }

  // For external font requests: Cache-first, fail silently offline so game never stalls
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => new Response('', { status: 204 }));
    })
  );
});
