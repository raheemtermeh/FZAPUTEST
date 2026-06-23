const CACHE_NAME = 'funzone-cache-v1'
const OFFLINE_URLS = ['./', 'index.html']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(OFFLINE_URLS)
    })
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      )
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)

  // Only handle GET requests
  if (request.method !== 'GET') {
    return
  }

  // Skip non-http/https requests (e.g. chrome-extension)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return
  }

  // Don't cache images - always fetch fresh from network
  // This prevents stale image caching issues in Capacitor
  const isImage = request.headers.get('Accept')?.includes('image') ||
                  url.pathname.match(/\.(jpg|jpeg|png|gif|webp|svg|bmp|ico)(\?.*)?$/i)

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
        return caches.match(request)
      })
    )
    return
  }

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse
      }

      return fetch(request)
        .then((networkResponse) => {
          // Only cache basic successful responses
          if (
            !networkResponse ||
            networkResponse.status !== 200 ||
            networkResponse.type !== 'basic'
          ) {
            return networkResponse
          }

          const responseToCache = networkResponse.clone()
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(request, responseToCache))
            .catch(() => {
              // Ignore cache put failures; serve the network response
            })

          return networkResponse
        })
        .catch(() => caches.match('index.html'))
    })
  )
})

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


