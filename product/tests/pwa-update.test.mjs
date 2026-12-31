import assert from 'node:assert/strict'
import { createHash, webcrypto } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { canRefresh } from '../src/update-guard.ts'

test('only an idle, saved workspace may refresh', () => {
  const account = { ready: true, preferencesSaved: true }
  const book = { status: { phase: 'synced', ready: true } }
  assert.equal(canRefresh(account, {}), true)
  assert.equal(canRefresh(account, book), true)
  for (const flag of ['busy', 'readingSettings', 'restoringSession', 'recoveryPending',
    'settingsConflict', 'authEmail', 'authPassword', 'recoveryPassword']) {
    assert.equal(canRefresh({ ...account, [flag]: true }, book), false, flag)
  }
  assert.equal(canRefresh({ ...account, preferencesSaved: false }, book), false)
  for (const flag of ['dirty', 'editingMenu', 'editor', 'dialog', 'selected', 'showTransfer', 'awaitingWorkspace']) {
    assert.equal(canRefresh(account, { ...book, [flag]: true }), false, flag)
  }
  for (const issue of [{ pending: 1 }, { confirmed: 1 }, { held: true }, { phase: 'syncing' },
    { phase: 'conflict' }, { phase: 'offline' }, { ready: false }]) {
    assert.equal(canRefresh(account, { status: { ...book.status, ...issue } }), false)
  }
})

const origin = 'https://example.invalid'
const base = '/FoodDay/'
const version = 'foodday-full-021-0123456789abcdef'
const prior = 'foodday-full-020-0123456789abcdef'
const hash = value => createHash('sha256').update(value).digest('hex')
function fixture() {
  const listeners = {}
  const files = new Map([[prior, new Map()], ['unrelated', new Map()]])
  const network = new Map([[`${base}index.html`, 'index'], [`${base}assets/app.js`, 'code']])
  const hashes = Object.fromEntries([...network].map(([path, text]) => [path, hash(text)]))
  const client = { id: 'one', url: origin + base }
  const windows = [client]
  let activations = 0
  const self = {
    location: new URL(`${origin}${base}sw.js`),
    registration: { scope: origin + base },
    addEventListener: (type, listener) => { listeners[type] = listener },
    clients: { matchAll: async () => windows, claim: async () => {} },
    skipWaiting: async () => { activations++ },
  }
  const caches = {
    keys: async () => [...files.keys()],
    delete: async name => files.delete(name),
    open: async name => {
      if (!files.has(name)) files.set(name, new Map())
      const entries = files.get(name)
      return {
        match: async path => entries.get(path)?.clone(),
        put: async (path, response) => entries.set(path, response.clone()),
      }
    },
  }
  runInNewContext(readFileSync(new URL('../tools/worker.js', import.meta.url), 'utf8'), {
    self, caches, URL, Request, Response, base, version, build: 'new', hashes, crypto: webcrypto,
    fetch: async url => {
      const path = new URL(url.url ?? url, origin).pathname
      if (!network.has(path)) throw Error('offline')
      return new Response(network.get(path))
    },
  })
  async function dispatch(type, extra = {}) {
    let task
    listeners[type]({ ...extra, waitUntil: p => { task = p }, respondWith: p => { task = p } })
    return task
  }
  const message = async (type, build = 'new') => {
    let reply
    await dispatch('message', { data: { type, build }, source: client,
      ports: [{ postMessage: value => { reply = value } }] })
    return reply
  }
  return { network, files, windows, message, dispatch, registration: self.registration, activations: () => activations }
}

test('partial or wrong bytes never displace the old cache', async () => {
  const f = fixture()
  f.network.set(`${base}assets/app.js`, 'corrupt')
  await assert.rejects(f.dispatch('install'))
  assert.deepEqual([...f.files.keys()], [prior, 'unrelated'])
  assert.equal(f.activations(), 0)
})

test('offline static entry works while auth, cross-origin and private requests bypass cache', async () => {
  const f = fixture()
  await f.dispatch('install')
  f.network.clear()
  const fetch = request => f.dispatch('fetch', { request })
  assert.equal(await (await fetch(new Request(origin + base))).text(), 'index')
  for (const request of [
    new Request(`${origin}${base}?code=synthetic`),
    new Request(origin + base, { headers: { Authorization: 'synthetic' } }),
    new Request(origin + base, { headers: { Range: 'bytes=1-2' } }),
    new Request(origin + base, { method: 'POST' }),
    new Request(`${origin}/private`), new Request('https://other.invalid/FoodDay/'),
  ]) assert.equal(await fetch(request), undefined)
})

test('wait for a single client and a verified new launch before retiring old static files', async () => {
  const f = fixture()
  await f.dispatch('install')
  f.windows.push({ id: 'two', url: origin + base })
  await f.message('FD_ACTIVATE')
  assert.equal(f.activations(), 0)
  f.windows.pop()
  await f.message('FD_ACTIVATE')
  assert.equal(f.activations(), 1)
  await f.dispatch('activate')
  await f.message('FD_BOOTED', 'old')
  assert.ok(f.files.has(prior))
  await f.message('FD_BOOTED')
  assert.deepEqual([...f.files.keys()], ['unrelated', version])
})

test('the active worker does not delete a newer waiting cache', async () => {
  const f = fixture()
  await f.dispatch('install')
  const next = 'foodday-full-021-aaaaaaaaaaaaaaaa'
  f.files.set(next, new Map())
  f.registration.waiting = {}
  await f.message('FD_BOOTED')
  assert.ok(f.files.has(next))
})
