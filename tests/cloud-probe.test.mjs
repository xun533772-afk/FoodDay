import { test } from 'node:test'
import assert from 'node:assert/strict'
import { browserConfigurationStatus, launchIsolatedBrowser } from '../tools/browser-launcher.mjs'
import { assertCloudProbeApproved, serveCloudProbe } from '../tools/cloud-probe.mjs'

test('cloud probe requires explicit local approval switch', () => {
  assert.throws(() => assertCloudProbeApproved(undefined), /disabled by default/)
  assert.throws(() => assertCloudProbeApproved('0'), /disabled by default/)
  assert.doesNotThrow(() => assertCloudProbeApproved('1'))
})

test('cloud RLS probe: browser flow, no remote requests until submit, and in-memory credentials', async (t) => {
  const browserConfig = browserConfigurationStatus()
  if (browserConfig.status !== 'READY') return t.skip(`${browserConfig.status}: ${browserConfig.reason}`)
  const origin = 'https://fixture.supabase.co'
  const server = await serveCloudProbe(origin, 'sb_publishable_fixture', 0)
  t.after(() => server.close())
  assert.equal(server.address().address, '127.0.0.1')
  const base = `http://localhost:${server.address().port}/cloud-probe`
  const browser = await launchIsolatedBrowser({ purpose: 'local-cloud-probe-fixture' })
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  const ids = { 'a@example.invalid': 'user-a', 'b@example.invalid': 'user-b' }
  const tokens = { 'token-a': 'user-a', 'token-b': 'user-b' }
  let retainRow = false
  const rows = []
  const remoteRequests = []
  await page.route('**/*', async (route) => {
    const req = route.request()
    if (req.url().startsWith(`http://localhost:${server.address().port}/`)) return route.continue()
    const url = new URL(req.url())
    assert.equal(url.origin, origin)
    remoteRequests.push(`${req.method()} ${url.pathname}`)
    if (url.pathname === '/auth/v1/token') {
      const body = req.postDataJSON()
      assert.equal(body.password, 'local-fixture-password')
      const suffix = body.email === 'a@example.invalid' ? 'a' : 'b'
      return route.fulfill({
        json: { access_token: `token-${suffix}`, user: { id: ids[body.email] } },
      })
    }
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204 })
    const bearer = req.headers().authorization?.replace('Bearer ', '')
    const actor = tokens[bearer]
    if (url.pathname === '/rest/v1/rpc/foodday_p0_force_rollback')
      return route.fulfill({
        status: 400,
        json: { code: 'P0001', message: 'foodday_p0_expected_rollback' },
      })
    if (url.pathname === '/rest/v1/foodday_p0_cloud_probe') {
      if (req.method() === 'GET') {
        if (!actor) return route.fulfill({ status: 401, json: { code: '42501' } })
        const runId = url.searchParams.get('run_id').slice(3)
        const owner = url.searchParams.get('owner_id')?.slice(3)
        const found = rows.filter(
          (row) => row.run_id === runId && row.owner_id === actor && (!owner || owner === actor),
        )
        return route.fulfill({ json: found })
      }
      if (req.method() === 'POST') {
        if (!actor) return route.fulfill({ status: 401, json: { code: '42501' } })
        const body = req.postDataJSON()
        if (body.owner_id && body.owner_id !== actor)
          return route.fulfill({ status: 403, json: { code: '42501' } })
        const row = { run_id: body.run_id, owner_id: actor, note: body.note }
        rows.push(row)
        return route.fulfill({ status: 201, json: [row] })
      }
      if (req.method() === 'PATCH') return route.fulfill({ status: 200, json: [] })
      if (req.method() === 'DELETE') {
        const runId = url.searchParams.get('run_id').slice(3)
        const owner = url.searchParams.get('owner_id').slice(3)
        const deleted = rows.filter(
          (row) => row.run_id === runId && row.owner_id === owner && owner === actor,
        )
        if (retainRow && deleted.length && actor === 'user-a') return route.fulfill({ status: 204 })
        for (const row of deleted) rows.splice(rows.indexOf(row), 1)
        return route.fulfill({ status: 200, json: deleted })
      }
    }
    throw Error(`Unexpected probe request ${req.method()} ${url.pathname}`)
  })
  await page.goto(base)
  assert.equal(remoteRequests.length, 0)
  const submit = async () => {
    await page.fill('#email-a', 'a@example.invalid')
    await page.fill('#password-a', 'local-fixture-password')
    await page.fill('#email-b', 'b@example.invalid')
    await page.fill('#password-b', 'local-fixture-password')
    await page.click('#run')
  }
  await submit()
  await page.locator('#result').filter({ hasText: '匿名读取被拒绝' }).waitFor()
  await page.locator('#result').filter({ hasText: '匿名写入被拒绝' }).waitFor()
  await page
    .locator('#result')
    .filter({ hasText: '账号 A 本次临时行已清理并复核为 0 行' })
    .waitFor()
  await page
    .locator('#result')
    .filter({ hasText: '账号 B 本次临时行已清理并复核为 0 行' })
    .waitFor()
  assert.equal(await page.inputValue('#password-a'), '')
  assert.equal(await page.inputValue('#password-b'), '')
  assert.equal(await page.evaluate(() => Object.keys(localStorage).length), 0)
  assert.equal(
    (await page.locator('#result').innerText()).includes('local-fixture-password'),
    false,
  )
  assert.equal(rows.length, 0)
  assert.ok(remoteRequests.some((request) => request.includes('/rpc/foodday_p0_force_rollback')))
  assert.ok(
    remoteRequests.filter((request) => request.startsWith('POST /auth/v1/logout')).length === 2,
  )
  const summary = await page.locator('#result').innerText()
  assert.match(summary, /更新已回滚/)
  assert.doesNotMatch(summary, /FAIL|BLOCKED/)
  // An empty DELETE response cannot establish that the test row is gone.
  retainRow = true
  await submit()
  await page.locator('#result').filter({ hasText: '账号 A 临时行清理未能确认' }).waitFor()
  assert.doesNotMatch(await page.locator('#result').innerText(), /账号 A 本次临时行已清理/)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].owner_id, 'user-a')
})



