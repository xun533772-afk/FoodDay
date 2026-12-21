import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Gateway, wechatExchange, verifiedEmail } from '../prototype/gateway.ts'

// Only these provider boundaries use synthetic identities. No remote accounts.
export function fixture() {
  let now = 0
  const owner = randomUUID()
  const gateway = new Gateway(
    async (code) => {
      if (!code.startsWith('wx:')) throw Error('denied')
      return code.slice(3)
    },
    async (token) => {
      if (token !== 'verified') throw Error('denied')
      return owner
    },
    () => now,
  )
  return {
    gateway,
    owner,
    advance: (ms) => {
      now += ms
    },
  }
}

test('verified binding is explicit and maps subsequent login to the same owner', async () => {
  const { gateway: g, owner } = fixture()
  await assert.rejects(g.bind('wx:a', 'verified', false))
  await assert.rejects(g.bind('wx:a', 'forged', true))
  await assert.rejects(g.bind('forged', 'verified', true))
  await g.bind('wx:a', 'verified', true)
  assert.equal(g.verify((await g.login('wx:a')).access), owner)
  await assert.rejects(g.bind('wx:b', 'verified', true), /conflict/)
})
test('existing independent accounts cannot be silently merged', async () => {
  const { gateway: g, owner } = fixture()
  const first = await g.login('wx:a')
  const id = g.verify(first.access)
  assert.notEqual(id, owner)
  await assert.rejects(g.bind('wx:a', 'verified', true), /conflict/)
  assert.equal(g.verify((await g.login('wx:a')).access), id)
})
test('signature, access expiry, refresh rotation, replay and logout', async () => {
  const { gateway: g, advance } = fixture()
  const a = await g.login('wx:a')
  const id = g.verify(a.access)
  assert.throws(() => g.verify(`${a.access}x`))
  assert.throws(() => g.verify('a'))
  advance(301000)
  assert.throws(() => g.verify(a.access))
  const b = g.refresh(a.refresh)
  assert.equal(g.verify(b.access), id)
  assert.throws(() => g.refresh(a.refresh))
  g.revoke(b.access)
  assert.throws(() => g.verify(b.access))
  assert.throws(() => g.refresh(b.refresh))
  const c = await g.login('wx:a')
  advance(86401000)
  assert.throws(() => g.refresh(c.refresh))
})
test('provider adapters reject unverified email, bad code, outage and strip session key', async () => {
  const response = (data) => async () => Response.json(data)
  const config = { url: 'https://example.supabase.co', key: 'test' }
  await assert.rejects(verifiedEmail(config, 'token', response({ id: randomUUID() })))
  await assert.rejects(wechatExchange('app', 'secret', 'code', response({ errcode: 40029 })))
  await assert.rejects(
    wechatExchange('app', 'secret', 'code', async () => {
      throw Error('timeout')
    }),
    /provider/,
  )
  const id = await wechatExchange(
    'app',
    'secret',
    'code',
    response({ openid: 'openid', session_key: 'private' }),
  )
  assert.equal(id, 'app:openid')
})

test('binding via provider adapters rejects replay and preserves a confirmed Supabase identity', async () => {
  const owner = randomUUID()
  const used = new Set()
  const exchange = async (url) => {
    const code = url.searchParams.get('js_code')
    if (used.has(code)) return Response.json({ errcode: 40163 })
    used.add(code)
    return Response.json({ openid: 'p0', session_key: 'fixture' })
  }
  const readUser = async (url, options) => {
    assert.equal(url.pathname, '/auth/v1/user')
    assert.equal(options.headers.Authorization, 'Bearer proof')
    return Response.json({
      email: 'p0@example.invalid',
      email_confirmed_at: '2026-12-17T00:00:00Z',
      id: owner,
    })
  }
  const g = new Gateway(
    (code) => wechatExchange('app', 'fixture', code, exchange),
    (token) =>
      verifiedEmail({ url: 'https://example.supabase.co', key: 'fixture' }, token, readUser),
  )
  await g.bind('one', 'proof', true)
  await assert.rejects(g.login('one'), /denied/)
  assert.equal(g.verify((await g.login('two')).access), owner)
})

test('binding races: only one owner per WeChat identity and one identity per owner in one gateway', async () => {
  for (const sameOwner of [true, false]) {
    const owners = { a: randomUUID(), b: randomUUID() }
    const gateway = new Gateway(
      async (wx) => wx,
      async (proof) => owners[proof],
    )
    const pairs = [['wx-a', 'a'], sameOwner ? ['wx-b', 'a'] : ['wx-a', 'b']]
    const results = await Promise.allSettled(
      pairs.map(([wx, proof]) => gateway.bind(wx, proof, true)),
    )
    const winners = results.filter((result) => result.status === 'fulfilled')
    assert.equal(winners.length, 1)
    const index = results.indexOf(winners[0])
    assert.match(results[1 - index].reason.message, /conflict/)
    const [wx, proof] = pairs[index]
    await gateway.bind(wx, proof, true)
    assert.equal(gateway.verify((await gateway.login(wx)).access), owners[proof])
  }
})
