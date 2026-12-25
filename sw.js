const APP_CACHE = 'tignes-map-v17';
const TILE_CACHE = 'tignes-tiles-v1';
const NETWORK_TIMEOUT_MS = 2500;

const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './map_data.js',
  './tiles_manifest.json',
  './js/config.js',
  './js/state.js',
  './js/pois.js',
  './js/map.js',
  './js/gps.js',
  './js/search.js',
  './js/panels.js',
  './js/ui.js',
  './js/main.js',
  './vendor/leaflet.css',
  './vendor/leaflet.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== APP_CACHE && k !== TILE_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

function matchAppCache(req) {
  return caches.open(APP_CACHE).then((cache) =>
    cache.match(req).then((hit) => {
      if (hit) return hit;
      // Navigation fallback so shared links with query params (e.g. ?fbclid=...) still open offline
      if (req.mode === 'navigate') {
        return cache.match('./index.html').then((idx) => idx || cache.match('./'));
      }
      return undefined;
    })
  );
}

function fetchAndCache(req, cacheName) {
  return fetch(req).then((resp) => {
    if (resp && resp.ok) {
      const copy = resp.clone();
      caches.open(cacheName).then((cache) => cache.put(req, copy));
    }
    return resp;
  });
}

function networkWithTimeout(req, cacheName, timeoutMs) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      matchAppCache(req).then((cached) => {
        if (cached && !settled) {
          settled = true;
          resolve(cached);
        }
      });
    }, timeoutMs);

    fetchAndCache(req, cacheName)
      .then((resp) => {
        clearTimeout(timer);
        if (settled) return;
        // Fall back to cache if captive portal or server returns a non-OK error response
        if (!resp || !resp.ok) {
          matchAppCache(req).then((cached) => {
            if (!settled) {
              settled = true;
              resolve(cached || resp);
            }
          });
          return;
        }
        settled = true;
        resolve(resp);
      })
      .catch((err) => {
        clearTimeout(timer);
        if (settled) return;
        matchAppCache(req).then((cached) => {
          settled = true;
          if (cached) resolve(cached);
          else reject(err);
        });
      });
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Immutable static resort tiles: Cache-First in a persistent cache that survives app updates
  if (url.pathname.includes('/tiles/')) {
    event.respondWith(
      caches.open(TILE_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetchAndCache(req, TILE_CACHE);
        })
      )
    );
    return;
  }

  // App shell & route data: Network-First with 2.5s timeout + offline navigation fallback
  event.respondWith(networkWithTimeout(req, APP_CACHE, NETWORK_TIMEOUT_MS));
});
