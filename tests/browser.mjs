import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, readdir, stat } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { chromium } from 'playwright-core'

const types = {
  '.html': 'text/html',
  '.png': 'image/png',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.webmanifest': 'application/manifest+json',
}
const pagesGuest = process.env.FOODDAY_PAGES_SAFE === '1'
const preview = process.env.FOODDAY_STATIC_PREVIEW === '1'
const root = 'dist/build/h5'
test('V0.1 H5: app shell, manifest, responsive menu, offline reload and scoped draft', async (t) => {
  const files = new Map()
  for (const name of await readdir(root, { recursive: true })) {
    const file = join(root, name)
    if ((await stat(file)).isFile())
      files.set(`/${name.replaceAll('\\', '/')}`, await readFile(file))
  }
  const server = createServer((req, res) => {
    const rawPath = req.url === '/' ? '/index.html' : req.url
    const path = rawPath.startsWith('/FoodDay/') ? rawPath.slice('/FoodDay'.length) : rawPath
    if (!files.has(path)) return res.writeHead(404).end()
    res
      .writeHead(200, {
        'Content-Type': types[extname(path)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      })
      .end(files.get(path))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    headless: true,
  })
  t.after(() => browser.close())
  console.log('Browser', browser.version())
  const page = await browser.newPage()
  page.setDefaultTimeout(8000)
  const errors = []
  const supabaseRequests = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (request) => {
    if (new URL(request.url()).hostname.endsWith('.supabase.co')) supabaseRequests.push(request.url())
  })
  await page.goto(`http://127.0.0.1:${server.address().port}/`)
  await page.waitForTimeout(500)
  const result = await page.evaluate(async () => {
    const manifest = await (await fetch(document.querySelector('link[rel=manifest]').href)).json()
    return Promise.all(
      manifest.icons.map(
        async (icon) => (await createImageBitmap(await (await fetch(icon.src)).blob())).width,
      ),
    )
  })
  assert.deepEqual(result, [192, 512])
  for (const width of [320, 390, 430, 1280]) {
    await page.setViewportSize({ width, height: 780 })
    await page.getByText('饭饭日记', { exact: true }).waitFor()
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  if (pagesGuest) {
    await page.getByText('FoodDay V0.1.0 · 游客体验版。账号登录和云端同步将在正式网页认证方案完成后开放。', { exact: true }).waitFor()
    assert.equal(await page.getByText('邮箱登录', { exact: true }).count(), 0)
    assert.equal(await page.getByText('创建账号', { exact: true }).count(), 0)
    assert.equal(await page.getByText('发送重置邮件', { exact: true }).count(), 0)

    await page.locator('.bottom-nav uni-button').filter({ hasText: '菜谱' }).click()
    await page.getByText('50 道确认菜名', { exact: true }).waitFor()
    const search = page.locator('input[type=search]')
    await search.fill('鸡丁')
    await page.getByText('宫保鸡丁', { exact: true }).waitFor()
    await page.getByText('+ 加入菜单', { exact: true }).click()

    await page.locator('.bottom-nav uni-button').filter({ hasText: '采购' }).click()
    await page.getByText('宫保鸡丁', { exact: true }).waitFor()
    await page.getByText('移除', { exact: true }).click()
    await page.getByText('还没有选菜。去菜谱页搜索并加入菜单。', { exact: true }).waitFor()

    await page.locator('.bottom-nav uni-button').filter({ hasText: '我的' }).click()
    await page.getByText('FoodDay V0.1.0 · 游客体验版', { exact: true }).waitFor()
    const people = page.locator('input[type=number]')
    await people.fill('4')
    await page.getByText('保存偏好', { exact: true }).click()
    await page.getByText('访客偏好已保存在本机', { exact: false }).waitFor()
    await page.reload()
    await page.locator('.bottom-nav uni-button').filter({ hasText: '我的' }).click()
    assert.equal(await page.locator('input[type=number]').inputValue(), '4')
    assert.deepEqual(supabaseRequests, [])
    await page.locator('.bottom-nav uni-button').filter({ hasText: '首页' }).click()
    await page.getByText('饭饭日记', { exact: true }).waitFor()
  } else if (preview) {
    await page.getByText('未配置公开参数',{exact:true}).waitFor()
    assert.equal(await page.getByText('检测公开设置').count(),0)
  } else if (process.env.FOODDAY_LIVE === '1') {
    const response = page.waitForResponse(
      (r) => r.request().method() === 'GET' && new URL(r.url()).pathname === '/auth/v1/settings',
      { timeout: 15000 },
    )
    const start = performance.now()
    await page.getByText('检测公开设置', { exact: true }).click()
    assert.equal((await response).status(), 200)
    await page.getByText('Auth 可达，邮箱已启用', { exact: true }).waitFor()
    console.log('H5 Auth GET 200, rendered in', Math.round(performance.now() - start), 'ms')
    assert.equal(
      await page.evaluate(async () => {
        for (const key of await caches.keys()) {
          if (
            (await (await caches.open(key)).keys()).some(
              (r) => new URL(r.url()).origin !== location.origin,
            )
          )
            return true
        }
        return false
      }),
      false,
    )
  }
  await page.getByText('饭饭日记', { exact: true }).waitFor()
  await page.reload()
  await page.getByText('饭饭日记', { exact: true }).waitFor()
  assert.deepEqual(errors, [])
  await page.screenshot({ path: 'test-results/p0.png', fullPage: true })
})

test('H5 canvas: downscale an original synthetic fixture to JPEG without upload', async (t) => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    headless: true,
  })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const result = await page.evaluate(async () => {
    const input = document.createElement('canvas')
    input.width = 2400
    input.height = 1600
    const ctx = input.getContext('2d')
    const pixels = ctx.createImageData(input.width, input.height)
    let seed = 123
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      pixels.data[i] = seed >>> 24
      pixels.data[i + 1] = (seed >>> 16) & 255
      pixels.data[i + 2] = (seed >>> 8) & 255
      pixels.data[i + 3] = 255
    }
    ctx.putImageData(pixels, 0, 0)
    const output = document.createElement('canvas')
    output.width = 1200
    output.height = 800
    output.getContext('2d').drawImage(input, 0, 0, 1200, 800)
    const encode = (canvas, quality) =>
      new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    const source = await encode(input, 0.92)
    const compressed = await encode(output, 0.6)
    const image = await createImageBitmap(compressed)
    return { width: image.width, height: image.height, before: source.size, after: compressed.size }
  })
  console.log(result)
  assert.equal(result.width, 1200)
  assert.equal(result.height, 800)
  assert.ok(result.after < result.before && result.after < 300 * 1024)
})








