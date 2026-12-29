// Only public static files under this exact application scope are eligible.
if (self.registration.scope !== new URL(base, self.location.origin).href) {
  throw Error('Unexpected preview scope')
}
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(version)
  await cache.addAll(paths.map(path => new Request(path, {cache:'reload', credentials:'omit', redirect:'error'})))
})()))
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix) && name !== version && /^[a-f0-9]{16}$/.test(name.slice(prefix.length))) {
      await caches.delete(name)
    }
  }
  await self.clients.claim()
})()))
self.addEventListener('fetch', event => {
  const r = event.request
  const url = new URL(r.url)
  if (r.method !== 'GET' || url.origin !== self.location.origin || url.search ||
      !url.pathname.startsWith(base) || r.headers.has('Authorization') || r.headers.has('Range')) return
  const path = url.pathname === base ? `${base}index.html` : url.pathname
  if (paths.includes(path)) event.respondWith(caches.open(version).then(async cache => (await cache.match(path)) || fetch(r)))
})
