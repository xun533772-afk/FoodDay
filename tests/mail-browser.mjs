import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright-core'
import { serveMailProbe } from '../tools/mail-probe.mjs'

// No real credentials or live outbound requests. Only synthetic Auth responses.
test('local mail probe: explicit submit, PKCE, login, recovery and failure handling', async (t) => {
  const origin = 'https://fixture.supabase.co'
  const server = await serveMailProbe(origin, 'sb_publishable_fixture', 0)
  t.after(() => server.close())
  assert.equal(server.address().address, '127.0.0.1')
  const base = `http://localhost:${server.address().port}/`
  assert.equal((await fetch(`${base}.env.local`)).status, 404)
  assert.equal((await fetch(base, { method: 'POST' })).status, 405)
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    headless: true,
  })
  t.after(() => browser.close())
  const page = await browser.newPage({ serviceWorkers: 'block' })
  page.setDefaultTimeout(5000)
  const requests = []
  const email = 'p0@example.invalid'
  const user = { id: 'fixture', email, email_confirmed_at: '2026-12-17' }
  const pass = 'testing-ONLY-2026'
  const replacement = 'testing-NEW-2026'
  let currentPassword = pass
  let unconfirmed = true
  let challenge,
    fail = false
  await page.route('**/*', async (route) => {
    const req = route.request()
    if (req.url().startsWith(base)) return route.continue()
    const url = new URL(req.url())
    if (url.origin !== origin) return route.abort()
    const path = url.pathname.slice('/auth/v1/'.length)
    requests.push(path)
    const body = req.postDataJSON() || {}
    if (fail)
      return route.fulfill({
        status: 429,
        json: { error_code: 'over_email_send_rate_limit', msg: email },
      })
    if (path === 'signup' || path === 'recover') {
      assert.equal(url.searchParams.get('redirect_to'), `${new URL(base).origin}${new URL(base).pathname === '/' ? '/' : '/phase0-mail/'}`)
      assert.equal(body.code_challenge_method, 's256')
      assert.equal(body.email, email)
      if (path === 'recover') assert.equal(body.password, undefined)
      challenge = body.code_challenge
      return route.fulfill({ json: path === 'signup' ? { id: 'fixture', email } : {} })
    }
    if (path === 'token' && body.password && unconfirmed) {
      return route.fulfill({ status: 400, json: { error_code: 'email_not_confirmed' } })
    }
    if (path === 'token') {
      if (body.auth_code)
        assert.equal(createHash('sha256').update(body.code_verifier).digest('base64url'), challenge)
      else if (body.password !== currentPassword)
        return route.fulfill({ status: 400, json: { error_code: 'invalid_credentials' } })
      return route.fulfill({ json: { access_token: 'fixture-token', user } })
    }
    if (path === 'user' || path === 'logout') {
      assert.equal(req.headers().authorization, 'Bearer fixture-token')
      if (path === 'user' && req.method() === 'PUT') {
        if (body.password === currentPassword)
          return route.fulfill({ status: 422, json: { error_code: 'same_password', msg: email } })
        assert.deepEqual(body, { password: replacement })
        currentPassword = body.password
      }
      return path === 'user' ? route.fulfill({ json: user }) : route.fulfill({ status: 204 })
    }
    return route.abort()
  })
  const click = (id) => page.locator(`#${id}`).click()
  const status = (text) => page.locator('#result').filter({ hasText: text }).waitFor()
  await page.setViewportSize({ width: 360, height: 780 })
  const primary = async (id, title) => {
    assert.equal(await page.isVisible(`#${id}`), true)
    assert.equal(await page.innerText(`#${id}`), title)
    assert.equal(await page.locator('section:not([hidden]) > button:visible').count(), 1)
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  }
  await page.goto(base)
  await primary('login', '登录')
  assert.equal(await page.isVisible('#signup'), false)
  await click('toSignup')
  await primary('signup', '注册并发送验证邮件')
  await click('signup')
  assert.equal(requests.length, 0)
  await page.fill('#email', email)
  await page.fill('#password', pass)
  await click('signup')
  await status('注册请求已受理')
  await click('backToLogin')
  await primary('login', '登录')
  assert.deepEqual(requests, ['signup'])
  assert.equal(await page.inputValue('#password'), '')
  await page.fill('#password', pass)
  await click('login')
  await status('邮箱尚未确认')
  unconfirmed = false
  await page.goto(`${base}?code=sample`)
  await status('邮箱已确认')
  assert.equal(page.url(), base)
  assert.deepEqual(requests, ['signup', 'token', 'token', 'user', 'logout'])
  await page.fill('#email', email)
  await page.fill('#password', pass)
  await click('login')
  await status('登录验证通过')
  await click('toRecover')
  await primary('recover', '发送重置邮件')
  assert.equal(await page.isVisible('#password'), false)
  assert.equal(await page.isVisible('#signup'), false)
  await click('recover')
  await status('重置请求已受理')
  assert.equal(await page.isVisible('#recover'), false)
  await page.reload()
  await status('重置邮件')
  assert.equal(requests.filter((path) => path === 'recover').length, 1)
  await page.goto(`${base}?code=next`)
  await status('重置链接已验证')
  await primary('update', '更新密码')
  assert.equal(await page.isVisible('#login'), false)
  await page.fill('#replacement', pass)
  await click('update')
  await status('更新密码失败')
  await status('HTTP 422')
  await status('请使用不同的新密码')
  assert.ok(!(await page.innerText('#result')).includes(email))
  await page.fill('#replacement', replacement)
  await click('update')
  await status('密码已更新')
  await primary('login', '登录')
  assert.deepEqual(requests.slice(-6), ['recover', 'token', 'user', 'user', 'user', 'logout'])
  await page.fill('#email', email)
  await page.fill('#password', pass)
  await click('login')
  await status('邮箱或测试密码错误')
  await page.fill('#password', replacement)
  await click('login')
  await status('登录验证通过')
  assert.deepEqual(requests.slice(-4), ['token', 'token', 'user', 'logout'])
  const beforeReplay = requests.length
  await page.goto(`${base}?code=next`)
  await status('没有匹配')
  assert.equal(requests.length, beforeReplay)
  assert.equal(await page.isVisible('#reset'), false)
  await page.goto(`${base}?error=access_denied&error_code=otp_expired&error_description=private`)
  await status('链接已过期或已使用')
  assert.ok(!(await page.innerText('#result')).includes('private'))
  assert.equal(page.url(), base)
  await page.goto(`${base}phase0-mail/?error=access_denied&error_code=otp_expired`)
  await status('链接已过期或已使用')
  assert.equal(page.url(), `${base}phase0-mail/`)
  fail = true
  await click('toRecover')
  await page.fill('#email', email)
  await click('recover')
  await status('429')
  assert.ok(!(await page.locator('#result').innerText()).includes(email))
  assert.equal(await page.evaluate(() => Object.keys(localStorage).length), 0)
})
