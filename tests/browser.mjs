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
const preview = process.env.FOODDAY_STATIC_PREVIEW === '1'
const root = preview ? 'dist/phase0-preview' : 'dist/build/h5'
test('PWA: app shell, manifest, version change, offline reload, scoped draft and local image', async (t) => {
  const files = new Map()
  for (const name of await readdir(root, { recursive: true })) {
    const file = join(root, name)
    if ((await stat(file)).isFile())
      files.set(`/${name.replaceAll('\\', '/')}`, await readFile(file))
  }
  const server = createServer((req, res) => {
    const path = req.url === '/' ? '/index.html' : req.url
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
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`http://127.0.0.1:${server.address().port}/`)
  await page.waitForFunction(() => navigator.serviceWorker.controller)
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
    await page.getByText('保存测试草稿', { exact: true }).waitFor()
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  if (preview) {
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
              (r) => new URL(r.url).origin !== location.origin,
            )
          )
            return true
        }
        return false
      }),
      false,
    )
  }
  const picker = page.waitForEvent('filechooser')
  await page.getByText('选择测试图片').click()
  await (await picker).setFiles(join(root,'icon-512.png'))
  await page.getByText(/已读取/).waitFor()
  await page.locator('input').first().fill('P0 offline')
  await page.getByText('保存测试草稿', { exact: true }).click()
  await page.getByText('已保存到本机').waitFor()
  const keys = () => page.evaluate(() => caches.keys())
  const before = await keys()
  assert.equal(before.length, 1)
  files.set(
    '/sw.js',
    Buffer.from(files.get('/sw.js').toString().replace('foodday-p0-', 'foodday-p0-next-')),
  )
  await page.evaluate(async () => {
    // Cache deletion can finish before the new worker controls the tab.
    const previous = navigator.serviceWorker.controller
    await (await navigator.serviceWorker.ready).update()
    if (navigator.serviceWorker.controller === previous) {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error('Worker handoff timeout')), 12000)
        navigator.serviceWorker.addEventListener(
          'controllerchange',
          () => {
            clearTimeout(timeout)
            resolve()
          },
          { once: true },
        )
      })
    }
  })
  await page.waitForFunction(async () => {
    const keys = await caches.keys()
    return (
      navigator.serviceWorker.controller?.state === 'activated' &&
      keys.length === 1 &&
      keys[0].startsWith('foodday-p0-next-')
    )
  })
  await page.context().setOffline(true)
  await page.reload()
  await page.waitForFunction(() => document.querySelector('input')?.value === 'P0 offline')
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
