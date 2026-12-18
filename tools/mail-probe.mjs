import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

export function serveMailProbe(origin, key, port = 3000) {
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(origin) || !/^sb_publishable_[\w-]+$/.test(key))
    throw Error('Check .env.local public parameters')
  const page = readFileSync(new URL('../prototype/mail.html', import.meta.url))
  const script = readFileSync(new URL('../prototype/mail.js', import.meta.url))
  const routes = new Map([
    ['/', ['text/html', Buffer.from(page.toString().replace('__SUPABASE_ORIGIN__', origin))]],
    ['/mail.js', ['text/javascript', script]],
    ['/config.json', ['application/json', JSON.stringify({ origin, key })]],
    ['/phase0-mail/', ['text/html', Buffer.from(page.toString().replace('__SUPABASE_ORIGIN__', origin))]],
    ['/phase0-mail/mail.js', ['text/javascript', script]],
    ['/phase0-mail/config.json', ['application/json', JSON.stringify({ origin, key })]],
  ])
  const server = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self' ${origin}; frame-ancestors 'none'; form-action 'none'; base-uri 'none'`,
    )
    if (req.headers.host !== `localhost:${server.address().port}`) return res.writeHead(403).end()
    if (req.method !== 'GET') return res.writeHead(405).end()
    const file = routes.get(req.url.split('?')[0])
    if (!file) return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': `${file[0]}; charset=utf-8` }).end(file[1])
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolve(server))
  })
}
if (import.meta.main) {
  const env = parseEnv(readFileSync('.env.local', 'utf8'))
  await serveMailProbe(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY)
  console.log('FoodDay P0  http://localhost:3000/  Ctrl+C to stop')
}
