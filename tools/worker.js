// The build prepends the version and the exact list of public shell files.
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version)
      await cache.addAll(paths.map((path) => new Request(path, { cache: 'reload' })))
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if ((name.startsWith('foodday-p0-') || name.startsWith('foodday-v010-pages-') || name.startsWith('foodday-v020-pages-')) && name !== version) await caches.delete(name)
      }
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.search ||
    request.headers.has('Authorization')
  )
    return
  const path = url.pathname === base ? `${base}index.html` : url.pathname
  if (paths.includes(path))
    event.respondWith(
      caches.open(version).then(async (cache) => (await cache.match(path)) || fetch(request)),
    )
})
