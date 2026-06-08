// FunZone Service Worker
// BUILD_TIME is replaced at Docker build time via sed
// This forces a unique cache name and triggers SW updates on every deployment

const CACHE_NAME = 'funzone-cache-{{BUILD_TIME}}';
const OFFLINE_URLS = ['./', 'index.html'];

// ---- Force skip waiting on install ----
self.addEventListener('install', (event) => {
  console.log(`[SW] Installing ${CACHE_NAME}`);
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(OFFLINE_URLS);
    })
  );
  self.skipWaiting();
});

// ---- On activate, delete ALL old caches immediately ----
self.addEventListener('activate', (event) => {
  console.log(`[SW] Activating ${CACHE_NAME}`);
  event.waitUntil(
    caches.keys().then((keys) => {
      // Delete ALL caches that match the funzone-cache-* pattern
      return Promise.all(
        keys
          .filter((key) => key.startsWith('funzone-cache-'))
          .map((key) => {
            console.log(`[SW] Deleting old cache: ${key}`);
            return caches.delete(key);
          })
      );
    })
  );
  self.clients.claim();
});

// ---- Cache-first strategy for static assets ----
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only handle GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Skip non-http/https requests (e.g. chrome-extension)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return;
  }

  // Skip service worker itself to avoid caching the old version
  if (url.pathname.includes('sw.js')) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(request)
        .then((networkResponse) => {
          // Only cache basic successful responses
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
            .catch(() => {
              // Ignore cache put failures
            });

          return networkResponse;
        })
        .catch(() => caches.match('index.html'))
    })
  );
});