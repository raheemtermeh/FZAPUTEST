// FunZone Service Worker
// BUILD_TIME is replaced at Docker build time via sed
// This forces a unique cache name and triggers SW updates on every deployment

const CACHE_NAME = 'funzone-cache-{{BUILD_TIME}}';
const OFFLINE_URLS = ['./', 'index.html'];

// Inside the Capacitor native WebView the web assets are bundled in the APK and
// served from localhost (Android) / capacitor: (iOS). A cache-first worker here
// only serves stale content and hides new builds. When we detect that context
// the worker self-destructs: it caches nothing, deletes every existing cache,
// unregisters itself, and reloads open clients so requests hit the freshly
// bundled assets. On a real web host the original PWA caching behaviour is kept.
const IS_NATIVE_WEBVIEW =
  self.location.protocol === 'capacitor:' ||
  self.location.hostname === 'localhost';

// ---- Force skip waiting on install ----
self.addEventListener('install', (event) => {
  if (IS_NATIVE_WEBVIEW) {
    self.skipWaiting();
    return;
  }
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
  if (IS_NATIVE_WEBVIEW) {
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
        .then(() => self.registration.unregister())
        .then(() => self.clients.matchAll({ type: 'window' }))
        .then((clients) => clients.forEach((client) => client.navigate(client.url)))
        .catch(() => {
          // Best-effort cleanup; ignore failures
        })
    );
    return;
  }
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
  // Native WebView: never intercept, always use the bundled assets.
  if (IS_NATIVE_WEBVIEW) {
    return;
  }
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

  // Don't cache images - always fetch fresh from network
  // This prevents stale image caching issues in Capacitor
  const isImage = request.headers.get('Accept')?.includes('image') ||
                  url.pathname.match(/\.(jpg|jpeg|png|gif|webp|svg|bmp|ico)(\?.*)?$/i);

  if (isImage) {
    // For images, always fetch from network with no-cache headers
    event.respondWith(
      fetch(request, {
        cache: 'no-cache',
        headers: {
          ...request.headers,
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      }).catch(() => {
        // If network fails, try cache as fallback
        return caches.match(request);
      })
    );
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
              // Ignore cache put failures; serve the network response
            });

          return networkResponse;
        })
        .catch(() => caches.match('index.html'));
    })
  );
});

// Handle cache clearing messages
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CLEAR_IMAGE_CACHE') {
    event.waitUntil(
      caches.keys().then((cacheNames) =>
        Promise.all(
          cacheNames.map((cacheName) => {
            return caches.open(cacheName).then((cache) => {
              return cache.keys().then((keys) => {
                return Promise.all(
                  keys
                    .filter((request) => {
                      const url = new URL(request.url)
                      return url.pathname.match(/\.(jpg|jpeg|png|gif|webp|svg|bmp|ico)(\?.*)?$/i)
                    })
                    .map((request) => cache.delete(request))
                )
              })
            })
          })
        )
      )
    )
  }
})
