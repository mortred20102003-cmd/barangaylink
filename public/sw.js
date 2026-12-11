const CACHE_NAME = 'lamionlink-pwa-v2'

const PRECACHE_URLS = [
  '/',
  '/login',
  '/dashboard',
  '/dashboard/requests',
  '/dashboard/requests/new',
  '/dashboard/profile',
  '/dashboard/messages',
  '/dashboard/notifications',
  '/manifest.webmanifest',
  '/bongao-logo.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)

  // Only cache same-origin requests (HTML pages, /_next/static/*.js, CSS, images)
  if (url.origin !== self.location.origin) return

  // Network-first for HTML navigations so fresh builds update automatically
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
          return response
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match('/dashboard'))
        )
    )
    return
  }

  // Cache-first (with runtime caching) for JS bundles, CSS, fonts, and icons
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached

      return fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
          }
          return response
        })
        .catch(() => new Response('', { status: 503, statusText: 'Offline' }))
    })
  )
})