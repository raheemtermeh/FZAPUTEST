
const CACHE_NAME = 'funzone-static-v1'
const CORE_ASSETS = [
    '/',
    '/index.html',
    '/logo.png',
    '/src/main.tsx'
]

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
    )
})

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => Promise.all(keys.map((k) => (k !== CACHE_NAME ? caches.delete(k) : Promise.resolve())))).then(() => self.clients.claim())
    )
})

self.addEventListener('fetch', (event) => {
    const request = event.request
    // Use network-first for navigation, cache-first for others
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request)
                .then((resp) => {
                    const copy = resp.clone()
                    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
                    return resp
                })
                .catch(() => caches.match(request).then((r) => r || caches.match('/index.html')))
        )
        return
    }

    event.respondWith(
        caches.match(request).then((cached) => cached || fetch(request).then((resp) => {
            // Optionally cache fetched resource
            return resp
        })).catch(() => caches.match('/logo.png'))
    )
})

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


