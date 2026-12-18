import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

export function assertCloudProbeApproved(value) {
  if (value !== '1') throw Error('Cloud probe is disabled by default; review the impact and set FOODDAY_CLOUD_APPROVED=1 only after owner approval')
}

export function serveCloudProbe(url, key, port = 3010) {
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) || !/^sb_publishable_[\w-]+$/.test(key))
    throw Error('Check .env.local public parameters')
  const routes = new Map([
    [
      '/cloud-probe',
      ['text/html', readFileSync(new URL('../prototype/cloud-probe.html', import.meta.url))],
    ],
    [
      '/cloud-probe.js',
      ['text/javascript', readFileSync(new URL('../prototype/cloud-probe.js', import.meta.url))],
    ],
    ['/config', ['application/json', JSON.stringify({ url, key })]],
  ])
  const server = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self' ${url}; frame-ancestors 'none'; form-action 'none'; base-uri 'none'`,
    )
    if (req.headers.host !== `localhost:${server.address().port}`) return res.writeHead(403).end()
    if (req.method !== 'GET') return res.writeHead(405).end()
    const route = routes.get(req.url.split('?')[0])
    if (!route) return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': `${route[0]}; charset=utf-8` }).end(route[1])
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolve(server))
  })
}
if (import.meta.main) {
  assertCloudProbeApproved(process.env.FOODDAY_CLOUD_APPROVED)
  const env = parseEnv(readFileSync('.env.local', 'utf8'))
  await serveCloudProbe(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY)
  console.log('FoodDay P0 cloud probe  http://localhost:3010/cloud-probe  Ctrl+C to stop')
}
