import test from 'node:test'
import assert from 'node:assert/strict'
import { checkAuth } from '../src/services/probe.ts'

test('no request without exact HTTPS project origin and public key', async () => {
  for (const [url, key] of [
    ['', ''],
    ['http://p.supabase.co', 'sb_publishable_test'],
    ['https://p.supabase.co.evil.com', 'sb_publishable_test'],
    ['https://p.supabase.co', 'sb_secret_test'],
  ]) {
    assert.equal(await checkAuth(url, key, () => assert.fail('network')), '未配置有效的公开参数')
  }
})
test('check Auth settings, reject HTML fallback, network failure and HTTP errors', async () => {
  const run = (get) => checkAuth('https://p.supabase.co', 'sb_publishable_test', get)
  assert.equal(
    await run(async () => ({ statusCode: 200, data: { external: { email: true } } })),
    'Auth 可达，邮箱已启用',
  )
  assert.equal(await run(async () => ({ statusCode: 200, data: '<html>' })), '响应格式异常')
  assert.equal(await run(async () => ({ statusCode: 403 })), 'HTTP 403')
  assert.equal(
    await run(async () => {
      throw Error('timeout')
    }),
    '网络请求失败',
  )
})
