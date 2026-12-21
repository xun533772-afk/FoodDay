// Opt in explicitly. Only read service metadata, never user records or objects.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

const env = parseEnv(readFileSync('.env.local', 'utf8'))
const base = env.VITE_SUPABASE_URL
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(base) || !/^sb_publishable_[\w-]+$/.test(key)) {
  throw Error('Expected a Supabase project URL and publishable key')
}
async function get(path, accept = 'application/json') {
  const start = performance.now()
  try {
    const res = await fetch(base + path, {
      headers: { apikey: key, accept },
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    })
    const data = await res.json().catch(() => null)
    console.log(path, res.status, Math.round(performance.now() - start), 'ms')
    return { status: res.status, data }
  } catch (error) {
    throw Error(`${path} ${error.cause?.code || error.name}`)
  }
}
test('Auth exposes email signup with confirmation required', async () => {
  const { status, data } = await get('/auth/v1/settings')
  assert.equal(status, 200)
  const settings = {
    email: data?.external?.email,
    disable_signup: data?.disable_signup,
    mailer_autoconfirm: data?.mailer_autoconfirm,
  }
  console.log(settings)
  assert.deepEqual(settings, { email: true, disable_signup: false, mailer_autoconfirm: false })
})
test('Auth requires a user session for the current profile', async () => {
  const { status } = await get('/auth/v1/user')
  assert.ok(status === 401 || status === 403)
})
test('REST schema endpoint requires a server key', async () => {
  const { status, data } = await get('/rest/v1/', 'application/openapi+json')
  assert.equal(status, 401)
  assert.ok(data?.message === 'Secret API key required')
})
test('Storage bucket listing responds to the anonymous client', async () => {
  const { status, data } = await get('/storage/v1/bucket')
  assert.equal(status, 200)
  assert.ok(Array.isArray(data))
  console.log('Buckets visible to anonymous client:', data.length)
})

test('Data API handles an empty projection against the local fixture name', async () => {
  const { status, data } = await get('/rest/v1/p0_probe?select=id&limit=0')
  if (status === 404 && data?.code === 'PGRST205') {
    console.log('PostgREST reached, fixture absent from API schema')
    return
  }
  assert.equal(status, 200)
  assert.ok(Array.isArray(data) && data.length === 0)
})
