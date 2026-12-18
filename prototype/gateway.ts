// Server-only P0 experiment. A process restart discards all sessions and mappings.
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'

type Provider = (proof: string) => Promise<string>
async function provider(url: URL, request: typeof fetch, headers = {}) {
  try {
    const response = await request(url, {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    })
    if (response.ok) return await response.json()
  } catch {
    /* Never propagate a URL containing secrets. */
  }
  throw Error('provider unavailable')
}
export async function wechatExchange(appid: string, secret: string, code: string, request = fetch) {
  if (!appid || !secret || !code) throw Error('denied')
  const url = new URL('https://api.weixin.qq.com/sns/jscode2session')
  url.search = new URLSearchParams({
    appid,
    secret,
    js_code: code,
    grant_type: 'authorization_code',
  }).toString()
  const data = await provider(url, request)
  if (data?.errcode || typeof data?.openid !== 'string' || !data.openid || !data.session_key)
    throw Error('denied')
  return `${appid}:${data.openid}`
}
export async function verifiedEmail(
  config: { url: string; key: string },
  token: string,
  request = fetch,
) {
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(config.url) || !token) throw Error('denied')
  const data = await provider(new URL('/auth/v1/user', config.url), request, {
    apikey: config.key,
    Authorization: `Bearer ${token}`,
  })
  if (!data?.email_confirmed_at || !data.email || !data.id || data.is_anonymous)
    throw Error('denied')
  return String(data.id)
}

const hash = (value: string) => createHash('sha256').update(value).digest('hex')
type Session = { owner: string; accessUntil: number; refreshUntil: number; digest: string }
export class Gateway {
  #key = randomBytes(32)
  #identities = new Map<string, string>()
  #sessions = new Map<string, Session>()
  #wx: Provider
  #email: Provider
  #now: () => number
  constructor(wx: Provider, email: Provider, now = Date.now) {
    this.#wx = wx
    this.#email = email
    this.#now = now
  }
  async bind(code: string, bearer: string, confirmed: boolean) {
    if (confirmed !== true) throw Error('denied')
    const [wx, owner] = await Promise.all([this.#wx(code), this.#email(bearer)])
    if (!wx || !owner) throw Error('denied')
    if (this.#identities.get(wx) === owner) return
    if (this.#identities.has(wx) || [...this.#identities.values()].includes(owner))
      throw Error('conflict')
    this.#identities.set(wx, owner)
  }
  async login(code: string) {
    const wx = await this.#wx(code)
    if (!wx) throw Error('denied')
    const owner = this.#identities.get(wx) ?? randomUUID()
    this.#identities.set(wx, owner)
    return this.#issue(owner, this.#now() + 86400000)
  }
  #sign(id: string) {
    return createHmac('sha256', this.#key).update(id).digest('base64url')
  }
  #issue(owner: string, refreshUntil: number) {
    const id = randomUUID()
    const refresh = `${id}.${randomBytes(32).toString('base64url')}`
    this.#sessions.set(id, {
      owner,
      accessUntil: Math.min(this.#now() + 300000, refreshUntil),
      refreshUntil,
      digest: hash(refresh),
    })
    return { access: `${id}.${this.#sign(id)}`, refresh }
  }
  verify(access: string) {
    const [id] = access.split('.')
    const entry = this.#sessions.get(id)
    const expected = Buffer.from(`${id}.${this.#sign(id)}`)
    const actual = Buffer.from(access)
    if (
      !entry ||
      this.#now() >= entry.accessUntil ||
      actual.length !== expected.length ||
      !timingSafeEqual(expected, actual)
    )
      throw Error('denied')
    return entry.owner
  }
  refresh(refresh: string) {
    const [id] = refresh.split('.')
    const entry = this.#sessions.get(id)
    if (!entry || entry.digest !== hash(refresh) || this.#now() >= entry.refreshUntil)
      throw Error('denied')
    this.#sessions.delete(id)
    return this.#issue(entry.owner, entry.refreshUntil)
  }
  revoke(access: string) {
    this.verify(access)
    this.#sessions.delete(access.split('.')[0])
  }
}
