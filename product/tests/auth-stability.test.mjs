// Run with Node 24: node --experimental-test-module-mocks --test tests/*.test.mjs
import assert from 'node:assert/strict'
import { beforeEach, mock, test } from 'node:test'
import { createPinia, setActivePinia } from 'pinia'

const auth = {}
const owner = () => ({ user: { id: crypto.randomUUID() } })
let listener, app, removed
mock.module('../src/services/supabase.ts', {
  exports: {
    supabase: { auth }, backendReady: true, pagesDemo: false, emailCallback: () => undefined,
    scopedClient: () => { throw Error('No network in this test') },
  },
})
const { useFooddayStore } = await import('../src/stores.ts')
beforeEach(async (t) => {
  setActivePinia(createPinia())
  const memory = new Map()
  globalThis.uni = {
    getStorageSync: key => memory.get(key),
    setStorageSync: (key, value) => memory.set(key, value),
    removeStorageSync: key => memory.delete(key),
  }
  removed = 0
  auth.onAuthStateChange = callback => {
    listener = callback
    return { data: { subscription: { unsubscribe() { removed++ } } } }
  }
  auth.getSession = async () => ({ data: { session: null } })
  auth.signOut = async () => ({ error: null })
  app = useFooddayStore()
  app.init()
  await Promise.resolve()
  app.authEmail = 'demo@example.invalid'
  app.authPassword = 'x'.repeat(10)
  t.after(() => app.dispose())
})

test('one login request, no mode switch during submission', async () => {
  const wait = Promise.withResolvers()
  auth.signInWithPassword = mock.fn(() => wait.promise)
  const first = app.authenticate()
  void app.authenticate()
  app.setAuthMode('signup')
  assert.equal(auth.signInWithPassword.mock.callCount(), 1)
  assert.equal(app.authMode, 'login')
  wait.resolve({ error: { code: 'invalid_credentials' } })
  await first
  assert.equal(app.busy, false)
})

for (const [error, hint] of [
  [{ code: 'email_not_confirmed' }, /验证邮箱|邮箱尚未确认/],
  [{ code: 'invalid_credentials' }, /邮箱或密码/],
  [{ name: 'AuthRetryableFetchError' }, /网络/],
  [{ name: 'TimeoutError' }, /超时/],
  [{ code: 'session_expired' }, /重新登录/],
]) {
  test(`login feedback: ${error.code ?? error.name}`, async () => {
    auth.signInWithPassword = async () => ({ error: { ...error, message: 'internal-detail' } })
    await app.authenticate()
    assert.match(app.authMessage, hint)
    assert.doesNotMatch(app.authMessage, /internal-detail/)
  })
}

test('exit is single-flight, failed exit retains identity, retry restores guest', async () => {
  const user = owner()
  listener('SIGNED_IN', user)
  const wait = Promise.withResolvers()
  auth.signOut = mock.fn(() => wait.promise)
  const first = app.signOut()
  void app.signOut()
  assert.equal(auth.signOut.mock.callCount(), 1)
  assert.equal(app.busy, true)
  wait.resolve({ error: { status: 503 } })
  await first
  assert.equal(app.session.user.id, user.user.id)
  assert.match(app.authMessage, /退出.*重试/)
  auth.signOut = async () => ({ error: null })
  await app.signOut()
  assert.equal(app.session, null)
  assert.equal(app.busy, false)
})

test('unexpected sign-out prompts login, late login error cannot overwrite it', async () => {
  const wait = Promise.withResolvers()
  auth.signInWithPassword = () => wait.promise
  const first = app.authenticate()
  listener('SIGNED_IN', owner())
  listener('SIGNED_OUT', null)
  wait.resolve({ error: { code: 'invalid_credentials' } })
  await first
  assert.match(app.authMessage, /重新登录/)
  assert.equal(app.authPassword, '')
})

test('a late sign-out failure cannot affect the next account or its pending action', async () => {
  listener('SIGNED_IN', owner())
  const pending = Promise.withResolvers()
  auth.signOut = () => pending.promise
  const old = app.signOut()
  const next = owner()
  listener('SIGNED_IN', next)
  const second = Promise.withResolvers()
  auth.signOut = () => second.promise
  const current = app.signOut()
  pending.reject(Error('offline'))
  await old
  assert.equal(app.session.user.id, next.user.id)
  assert.doesNotMatch(app.authMessage, /退出未确认/)
  assert.equal(app.busy, true)
  second.resolve({ error: null })
  await current
  assert.equal(app.session, null)
})

test('disposed callbacks cannot reattach an old identity', () => {
  const old = listener
  app.dispose()
  app.init()
  assert.equal(removed, 1)
  old('SIGNED_IN', owner())
  assert.equal(app.session, null)
})

test('a late password update never signs out the next user', async () => {
  listener('PASSWORD_RECOVERY', owner())
  app.recoveryPassword = 'x'.repeat(10)
  const wait = Promise.withResolvers()
  auth.updateUser = () => wait.promise
  auth.signOut = mock.fn(async () => ({ error: null }))
  const update = app.updatePassword()
  listener('SIGNED_OUT', null)
  const next = owner()
  listener('SIGNED_IN', next)
  wait.resolve({ error: null })
  await update
  assert.equal(auth.signOut.mock.callCount(), 0)
  assert.equal(app.session.user.id, next.user.id)
})

test('password recovery completes when the signed-out event precedes the response', async () => {
  listener('PASSWORD_RECOVERY', owner())
  app.recoveryPassword = 'x'.repeat(10)
  auth.updateUser = async () => ({ error: null })
  auth.signOut = mock.fn(async () => {
    listener('SIGNED_OUT', null)
    return { error: null }
  })
  await app.updatePassword()
  assert.equal(auth.signOut.mock.callCount(), 1)
  assert.equal(app.session, null)
  assert.equal(app.loginRequired, false)
  assert.equal(app.recoveryPending, false)
  assert.match(app.authMessage, /密码已更新/)
})

test('invalid email is caught before calling auth', async () => {
  auth.signInWithPassword = mock.fn()
  app.authEmail = 'missing-domain'
  await app.authenticate()
  assert.equal(auth.signInWithPassword.mock.callCount(), 0)
  assert.match(app.authMessage, /邮箱地址/)
})
