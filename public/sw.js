// FunZone Service Worker
// BUILD_TIME is replaced at Docker build time via sed.
// In local dev the placeholder is NOT replaced, so CACHE_NAME still contains a
// '{' brace. In that case we treat it as development and SELF-DESTRUCT: clear
// all caches, reload open tabs, and unregister, so the latest code always loads
// (a stale cache-first bundle was causing background API polling in dev).

const CACHE_NAME = 'funzone-cache-{{BUILD_TIME}}';
const OFFLINE_URLS = ['./', 'index.html'];
const IS_DEV = CACHE_NAME.includes('{');

// Inside the Capacitor native WebView the web assets are bundled in the APK and
// served from localhost (Android) / capacitor: (iOS). A cache-first worker here
// only serves stale content and hides new builds, so we treat it like dev and
// self-destruct. On a real web host (production) the PWA caching behaviour is kept.
const IS_NATIVE_WEBVIEW =
  self.location.protocol === 'capacitor:' ||
  self.location.hostname === 'localhost';

const SELF_DESTRUCT = IS_DEV || IS_NATIVE_WEBVIEW;

if (SELF_DESTRUCT) {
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
  // No fetch handler here: every request goes straight to the network / the
  // freshly bundled native assets.
} else {
  // ---- Production web: cache-first with per-build cache busting ----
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

    // Don't cache images - always fetch fresh from network. This prevents stale
    // image caching issues (the same reason images are bypassed in Capacitor).
    const isImage = request.headers.get('Accept')?.includes('image') ||
                    url.pathname.match(/\.(jpg|jpeg|png|gif|webp|svg|bmp|ico)(\?.*)?$/i);

    if (isImage) {
      event.respondWith(
        fetch(request, {
          cache: 'no-cache',
          headers: {
            ...request.headers,
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
          }
        }).catch(() => caches.match(request))
      );
      return;
    }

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
              .catch(() => {
                // Ignore cache put failures; serve the network response
              });

            return networkResponse;
          })
          .catch(() => caches.match('index.html'));
      })
    );
  });

  // Handle cache clearing messages (used to flush stale images at runtime)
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
                        const u = new URL(request.url)
                        return u.pathname.match(/\.(jpg|jpeg|png|gif|webp|svg|bmp|ico)(\?.*)?$/i)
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
}
