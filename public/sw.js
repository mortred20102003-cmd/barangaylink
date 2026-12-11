const CACHE_NAME = 'lamionlink-pwa-v3'

const CORE_ROUTES = [
  '/',
  '/login',
  '/register',
  '/dashboard',
  '/dashboard/requests',
  '/dashboard/announcements',
  '/dashboard/profile',
  '/dashboard/messages',
  '/dashboard/notifications',
]

// 1. Install: pre-cache core shell routes and take control immediately
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        CORE_ROUTES.map((route) =>
          fetch(route, { cache: 'reload' })
            .then((res) => {
              if (res.ok) return cache.put(route, res)
            })
            .catch(() => {})
        )
      )
    })
  )
  self.skipWaiting()
})

// 2. Activate: remove outdated caches and claim all open tabs
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  )
  self.clients.claim()
})

// 3. Fetch: Network-first with automatic cache fallback for GET requests
self.addEventListener('fetch', (event) => {
  const { request } = event

  // Only cache same-origin GET requests (skip Supabase API & POST requests)
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Handle page navigations (HTML)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const copy = networkResponse.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
          }
          return networkResponse
        })
        .catch(async () => {
          const cachedExact = await caches.match(request)
          if (cachedExact) return cachedExact

          const cachedPath = await caches.match(url.pathname)
          if (cachedPath) return cachedPath

          const cachedDashboard = await caches.match('/dashboard')
          if (cachedDashboard) return cachedDashboard

          return caches.match('/')
        })
    )
    return
  }

  // Handle Next.js static chunks, images, fonts, and RSC payloads
  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.ok) {
          const copy = networkResponse.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
        }
        return networkResponse
      })
      .catch(async () => {
        const cached = await caches.match(request)
        if (cached) return cached

        // Return an empty 503 response for uncached RSC prefetch calls instead of crashing
        return new Response('', { status: 503, statusText: 'Offline' })
      })
  )
})