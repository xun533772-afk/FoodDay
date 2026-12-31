// base, build, version and hashes are generated together by pwa.mjs.
const scope = new URL(base, self.location.origin).href
if (self.registration.scope !== scope) throw Error('Unexpected application scope')

const entries = Object.entries(hashes)
async function valid(response, expected) {
  if (response?.status !== 200 || response.redirected) return false
  const bytes = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer())
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('') === expected
}
async function download(path) {
  const response = await fetch(new URL(path, self.location.origin).href, {
    credentials: 'omit', cache: 'no-store', redirect: 'error',
  })
  if (!await valid(response, hashes[path])) throw Error('Static integrity failure')
  return response
}
async function complete() {
  const cache = await caches.open(version)
  const checks = await Promise.all(entries.map(async ([path, expected]) =>
    valid(await cache.match(path), expected)))
  return checks.every(Boolean)
}
async function install() {
  const cache = await caches.open(version)
  try {
    // Bound parallelism. Wait for all outstanding writes before removing a failed candidate.
    for (let i = 0; i < entries.length; i += 6) {
      const batch = await Promise.allSettled(entries.slice(i, i + 6).map(async ([path]) =>
        cache.put(path, await download(path))))
      if (batch.some(result => result.status === 'rejected')) throw Error('Incomplete static files')
    }
    if (!await complete()) throw Error('Incomplete cache')
  } catch (error) {
    await caches.delete(version)
    throw error
  }
}
self.addEventListener('install', event => event.waitUntil(install()))

async function onlyWindow(source) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const app = windows.filter(client => client.url.startsWith(scope))
  return app.length === 1 && app[0].id === source.id
}

self.addEventListener('message', event => {
  const { source, data, ports } = event
  if (!source?.url?.startsWith(scope) || !data || !ports[0]) return
  const reply = state => ports[0].postMessage({ state, build })
  event.waitUntil((async () => {
    if (data.type === 'FD_VERSION') return reply('version')
    if (data.build !== build) return reply('stale')
    if (!await onlyWindow(source)) return reply('other-window')
    if (!await complete()) return reply('incomplete')
    if (data.type === 'FD_ACTIVATE') {
      if (!await onlyWindow(source)) return reply('other-window')
      await self.skipWaiting()
      return reply('activating')
    }
    if (data.type === 'FD_BOOTED') {
      // Old caches survive until a healthy page from this build is the sole remaining client.
      for (const name of await caches.keys()) {
        if (name !== version && /^foodday-full-02[01]-[a-f0-9]{16}$/.test(name)) {
          if (!await onlyWindow(source)) return reply('other-window')
          // A just-installed candidate owns a cache too. Never retire it from an older worker.
          if (self.registration.installing || self.registration.waiting || self.registration.active?.state === 'redundant')
            return reply('updating')
          await caches.delete(name)
        }
      }
      return reply('booted')
    }
    return reply('verified')
  })().catch(() => reply('incomplete')))
})

self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', event => {
  const r = event.request
  const url = new URL(r.url)
  if (r.method !== 'GET' || url.origin !== self.location.origin || url.search ||
      !url.pathname.startsWith(base) || r.headers.has('Authorization') || r.headers.has('Range')) return
  const path = url.pathname === base ? `${base}index.html` : url.pathname
  if (!Object.hasOwn(hashes, path)) return
  event.respondWith((async () => {
    const cache = await caches.open(version)
    const hit = await cache.match(path)
    if (hit) return hit
    // Never serve bytes from a newer deployment under this worker's manifest.
    const fresh = await download(path)
    await cache.put(path, fresh.clone()).catch(() => {})
    return fresh
  })())
})
