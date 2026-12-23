import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, readdir, stat } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { launchIsolatedBrowser } from '../tools/browser-launcher.mjs'

const types = {
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.webmanifest': 'application/manifest+json',
}
const root = 'dist/build/h5'
export async function launchApp(t, viewport, { blockImages = false } = {}) {
  const base = JSON.parse(await readFile(join(root, 'manifest.webmanifest'), 'utf8')).scope
  if (process.env.FOODDAY_PAGES_SAFE === '1') assert.equal(base, '/FoodDay/')
  const files = new Map()
  for (const name of await readdir(root, { recursive: true })) {
    const file = join(root, name)
    if ((await stat(file)).isFile())
      files.set(`/${name.replaceAll('\\', '/')}`, await readFile(file))
  }
  const server = createServer((req, res) => {
    const raw = req.url.split('?')[0]
    if (!raw.startsWith(base)) return res.writeHead(404).end()
    const path = raw === base ? '/index.html' : raw.slice(base.length - 1)
    if (!files.has(path)) return res.writeHead(404).end()
    res
      .writeHead(200, {
        'Content-Type': types[extname(path)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        ...(blockImages ? { 'Content-Security-Policy': `img-src 'none'` } : {}),
      })
      .end(files.get(path))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const browser = await launchIsolatedBrowser({ purpose: 'browser-regression' })
  t.after(() => browser.close())
  console.log('Browser', browser.version())
  const page = await browser.newPage({ viewport })
  page.setDefaultTimeout(8000)
  const errors = []
  const supabaseRequests = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (request) => {
    if (new URL(request.url()).hostname.endsWith('.supabase.co'))
      supabaseRequests.push(request.method())
  })
  if (process.env.FOODDAY_LIVE !== '1' || base !== '/')
    await page.route('**/*.supabase.co/**', (route) => route.abort())
  t.after(() => {
    assert.deepEqual(errors, [])
    if (base !== '/' || process.env.FOODDAY_LIVE !== '1') assert.deepEqual(supabaseRequests, [])
  })
  await page.goto(`http://127.0.0.1:${server.address().port}${base}`)
  await page.locator('.bottom-nav').waitFor()
  return { page, pagesGuest: base === '/FoodDay/', errors, supabaseRequests }
}

