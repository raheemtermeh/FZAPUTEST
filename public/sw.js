// FunZone Service Worker
// BUILD_TIME is replaced at Docker build time via sed.
// In local dev the placeholder is NOT replaced, so CACHE_NAME still contains a
// '{' brace. In that case we treat it as development and SELF-DESTRUCT: clear
// all caches, reload open tabs, and unregister, so the latest code always loads
// (a stale cache-first bundle was causing background API polling in dev).

const CACHE_NAME = 'funzone-cache-{{BUILD_TIME}}';
const OFFLINE_URLS = ['./', 'index.html'];
const IS_DEV = CACHE_NAME.includes('{');

if (IS_DEV) {
  self.addEventListener('install', () => {
    self.skipWaiting();
  });

  self.addEventListener('activate', (event) => {
    event.waitUntil(
      (async () => {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
        await self.clients.claim();
        const clients = await self.clients.matchAll({ type: 'window' });
        clients.forEach((client) => {
          try {
            client.navigate(client.url);
          } catch (e) {
            // Ignore navigation failures
          }
        });
        await self.registration.unregister();
      })()
    );
  });
  // No fetch handler in development: everything goes straight to the network.
} else {
  // ---- Production: cache-first with per-build cache busting ----
  self.addEventListener('install', (event) => {
    console.log(`[SW] Installing ${CACHE_NAME}`);
    event.waitUntil(
      caches.open(CACHE_NAME).then((cache) => cache.addAll(OFFLINE_URLS))
    );
    self.skipWaiting();
  });

  self.addEventListener('activate', (event) => {
    console.log(`[SW] Activating ${CACHE_NAME}`);
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('funzone-cache-'))
            .map((key) => caches.delete(key))
        )
      )
    );
    self.clients.claim();
  });

  self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    if (request.method !== 'GET') return;
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
    if (url.pathname.includes('sw.js')) return;

    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) return cachedResponse;

        return fetch(request)
          .then((networkResponse) => {
            if (
              !networkResponse ||
              networkResponse.status !== 200 ||
              networkResponse.type !== 'basic'
            ) {
              return networkResponse;
            }

            const responseToCache = networkResponse.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, responseToCache))
              .catch(() => {});

            return networkResponse;
          })
          .catch(() => caches.match('index.html'));
      })
    );
  });
}
