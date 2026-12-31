import assert from 'node:assert/strict'
import { beforeEach, mock, test } from 'node:test'
import { createPinia, setActivePinia } from 'pinia'
import { defaults, settings } from '../src/kitchen.ts'

let app, memory, read, write, change
const auth = {
  getSession: async () => ({ data: { session: null } }),
  onAuthStateChange(callback) {
    change = callback
    return { data: { subscription: { unsubscribe() {} } } }
  },
}
const query = result => ({
  eq() { return this },
  select() { return this },
  maybeSingle: result,
})
mock.module('../src/services/supabase.ts', {
  exports: {
    supabase: { auth }, pagesDemo: false, backendReady: true, emailCallback: () => undefined,
    scopedClient: () => ({
      from: () => ({
        select: () => query(read),
        insert: () => query(write),
        update: () => query(write),
      }),
    }),
  },
})
const { useFooddayStore } = await import('../src/stores.ts')
const login = () => change('SIGNED_IN', { user: { id: crypto.randomUUID() } })
const flush = () => new Promise(resolve => setTimeout(resolve, 0))
beforeEach(async t => {
  memory = new Map()
  globalThis.uni = {
    getStorageSync: k => memory.get(k),
    setStorageSync: (k, v) => memory.set(k, JSON.parse(JSON.stringify(v))),
    removeStorageSync: k => memory.delete(k),
  }
  read = async () => ({ data: null })
  write = mock.fn(async () => ({ data: { version: 1 } }))
  setActivePinia(createPinia())
  app = useFooddayStore()
  app.init()
  await Promise.resolve()
  t.after(() => app.dispose())
})

test('late A preference read does not replace B or guest data', async () => {
  const wait = Promise.withResolvers()
  read = () => wait.promise
  login()
  await flush()
  change('SIGNED_OUT', null)
  read = async () => ({ data: null })
  login()
  await flush()
  app.prefs.people = '4'
  wait.resolve({ data: { default_people: 9, version: 1 } })
  await flush()
  assert.equal(app.prefs.people, '4')
  assert.equal(memory.size, 0)
})

test('saving twice sends one request, stale completion cannot unlock B', async () => {
  login()
  await flush()
  const a = Promise.withResolvers()
  write = mock.fn(() => a.promise)
  const first = app.saveSettings()
  void app.saveSettings()
  assert.equal(write.mock.callCount(), 1)
  login()
  await flush()
  const b = Promise.withResolvers()
  write = mock.fn(() => b.promise)
  const next = app.saveSettings()
  assert.equal(write.mock.callCount(), 1)
  a.resolve({ data: { version: 1 } })
  await first
  assert.equal(app.busy, true)
  assert.equal(memory.size, 0)
  b.resolve({ data: { version: 1 } })
  await next
  assert.equal(app.busy, false)
})

test('field errors are specific and invalid preferences never reach storage', async () => {
  Object.assign(app.prefs, { people: '0', price: '2.567', appetite: 90 })
  await app.saveSettings()
  assert.match(app.preferenceErrors.people, /1–99/)
  assert.match(app.preferenceErrors.price, /金额/)
  assert.match(app.preferenceErrors.appetite, /食量/)
  assert.equal(memory.size, 0)
  Object.assign(app.prefs, { people: '99', price: '', appetite: 80 })
  assert.deepEqual(app.preferenceErrors, {})
  await app.saveSettings()
  assert.equal(memory.size, 1)
  assert.equal(settings(defaults()).takeaway_per_person, null)
  assert.equal(settings({ ...defaults(), price: '12.03' }).takeaway_per_person, 1203)
})

test('failed read and version conflict require explicit reload before writing', async () => {
  read = async () => { throw Error('offline') }
  login()
  await flush()
  await app.saveSettings()
  assert.equal(write.mock.callCount(), 0)
  read = async () => ({ data: null })
  await app.loadSettings()
  write = mock.fn(async () => ({ error: { code: '23505' } }))
  await app.saveSettings()
  await app.saveSettings()
  assert.equal(write.mock.callCount(), 1)
  assert.equal(app.settingsConflict, true)
  assert.match(app.settingsMessage, /重新读取/)
})

test('saving is blocked until the initial version is known, edits survive a slow read', async () => {
  const wait = Promise.withResolvers()
  read = () => wait.promise
  login()
  await flush()
  app.prefs.people = '7'
  await app.saveSettings()
  assert.equal(write.mock.callCount(), 0)
  wait.resolve({ data: { version: 4, default_people: 2 } })
  await flush()
  assert.equal(app.prefs.people, '7')
  assert.equal(app.settingsConflict, true)
  assert.equal(app.readingSettings, false)
})

test('guest preferences restore independently and a cache failure is visible', async () => {
  app.prefs.people = '6'
  await app.saveSettings()
  login()
  await flush()
  assert.equal(app.prefs.people, '2')
  globalThis.uni.setStorageSync = () => { throw Error('quota') }
  await app.saveSettings()
  assert.match(app.settingsMessage, /云端已保存.*缓存失败/)
  change('SIGNED_OUT', null)
  assert.equal(app.prefs.people, '6')
})

test('updates stay deferred until this exact guest preference edit is saved', async () => {
  assert.equal(app.preferencesSaved, true)
  app.prefs.people = '8'
  assert.equal(app.preferencesSaved, false)
  const save = globalThis.uni.setStorageSync
  globalThis.uni.setStorageSync = () => { throw Error('quota') }
  await app.saveSettings()
  assert.equal(app.preferencesSaved, false)
  globalThis.uni.setStorageSync = save
  await app.saveSettings()
  assert.equal(app.preferencesSaved, true)
})
