import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { checkedResult, checkStatus, withProfile } from '../tools/ci-apparmor.mjs'
import {
  browserPath,
  checkPath,
  checkSource,
  checkVersions,
  identity,
  profileText,
  runnerOnly,
} from '../tools/ci-chromium.mjs'
import { checkEvidence, checkInternal } from '../tools/chromium-sandbox-probe.mjs'
import { browserConfigurationStatus, isLocalRequest } from '../tools/browser-launcher.mjs'

const { name, root } = identity('52345', '1')
const path = browserPath(root)
const status = (profiles) => JSON.stringify({ version: '2', profiles, processes: {} })
const empty = status({ [`${name}-extra`]: 'unconfined' })
const loaded = status({ [name]: 'unconfined' })
const inspect = (p) => ({
  uid: ['/', '/home'].includes(p) ? 0 : 1001,
  mode: 0o755,
  nlink: 1,
  isDirectory: () => p !== path,
  isFile: () => p === path,
  isSymbolicLink: () => false,
})

test('status is parsed as an exact key, never a count or substring', () => {
  assert.equal(checkStatus(empty, name), false)
  assert.equal(checkStatus(loaded, name), true)
  for (const bad of [
    '133',
    '{',
    '{}',
    'null',
    '{"profiles":[]}',
    status({ [name]: 'enforce' }),
    status({ bad: 42 }),
  ])
    assert.throws(() => checkStatus(bad, name))
})

function simulation(results, fail, body = async () => {}) {
  const calls = []
  const run = (action) => {
    calls.push(action)
    if (action === fail) throw Error(`command ${action}`)
    if (action === 'query') return results.shift()
  }
  return {
    calls,
    done: withProfile(
      name,
      run,
      async () => {
        calls.push('test')
        await body()
      },
      () => {},
    ),
  }
}

test('same-name collision, query errors and malformed data cannot add or unload', async () => {
  for (const first of [loaded, 'broken', null]) {
    const s = simulation([first], first === null ? 'query' : null)
    await assert.rejects(s.done)
    assert.deepEqual(s.calls, ['query'])
  }
})
test('failed exclusive add cannot remove anyone else’s profile', async () => {
  const s = simulation([empty], 'add')
  await assert.rejects(s.done, /command add/)
  assert.deepEqual(s.calls, ['query', 'add'])
})
test('only a successful add owns cleanup even if verification or the browser fails', async () => {
  for (const second of ['broken', empty, loaded]) {
    const s = simulation([empty, second, empty], null, async () => {
      throw Error('probe failed')
    })
    await assert.rejects(s.done)
    assert.equal(s.calls.includes('test'), second === loaded)
    assert.deepEqual(s.calls.slice(-2), ['remove', 'query'])
  }
})
test('cleanup requires removal and a successful, absent post-query', async () => {
  for (const last of [loaded, 'bad', empty]) {
    const s = simulation([empty, loaded, last], last === empty ? 'remove' : null)
    await assert.rejects(s.done)
    assert.deepEqual(s.calls, ['query', 'add', 'query', 'test', 'remove', 'query'])
  }
  const s = simulation([empty, loaded, empty])
  await s.done
  assert.deepEqual(s.calls, ['query', 'add', 'query', 'test', 'remove', 'query'])
})
test('profile attachment is literal and run-specific', () => {
  assert.match(profileText('52345', '1'), new RegExp(`profile ${name} ${path} flags=`))
  for (const id of ['0', '*', '1\n', '123/../', '1 x', '1{2}'])
    assert.throws(() => identity(id, '1'))
  assert.throws(() => identity('1', '2'))
})
test('reject wrong revision, traversal, links, extra hard links, writable or foreign-owned paths', () => {
  const check = (p, real, stat = inspect) => checkPath(p, root, 1001, stat, () => real)
  check(path, path)
  for (const p of [
    path.replace('1259', '1258'),
    `${path}/../chrome`,
    `${path}*`,
    '/usr/bin/chromium',
  ])
    assert.throws(() => check(p, p))
  assert.throws(() => check(path, '/other'))
  for (const override of [
    { uid: 777 },
    { mode: 0o775 },
    { mode: 0o4755 },
    { isSymbolicLink: () => true },
    { isDirectory: () => false },
  ])
    assert.throws(() =>
      check(path, path, (p) => (p === root ? { ...inspect(p), ...override } : inspect(p))),
    )
  for (const override of [{ nlink: 2 }, { uid: 0 }, { mode: 0o644 }, { mode: 0o4777 }])
    assert.throws(() =>
      check(path, path, (p) => (p === path ? { ...inspect(p), ...override } : inspect(p))),
    )
})
test('only the pinned Chrome for Testing URL is accepted', () => {
  const line =
    'Download url: https://cdn.playwright.dev/builds/cft/160.0.8195.19/linux64/chrome-linux64.zip'
  checkSource(line)
  for (const bad of [
    '',
    line.replace('dev', 'invalid'),
    line.replace('.19/', '.18/'),
    `${line}\nDownload fallback 1: https://other/chrome-linux64.zip`,
  ])
    assert.throws(() => checkSource(bad))
})
test('Windows cannot enter any launch route, including the sandbox probe', () => {
  assert.throws(() => runnerOnly('win32', 1001, {}), /Linux/)
  assert.throws(() => runnerOnly('linux', 0, {}))
  if (process.platform === 'win32') assert.equal(browserConfigurationStatus().status, 'BLOCKED')
  for (const dir of ['tools', 'tests'])
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.mjs'))) {
      if (file === 'browser-launcher.mjs' || file === 'ci-sandbox.test.mjs') continue
      assert.doesNotMatch(
        readFileSync(`${dir}/${file}`, 'utf8'),
        /\.(launchPersistentContext|launch|connectOverCDP)\s*\(/,
        file,
      )
    }
  const launcher = readFileSync('tools/browser-launcher.mjs', 'utf8')
  assert.match(
    launcher,
    /const configuration = browserConfigurationStatus\(\)[\s\S]*?throw new Error[\s\S]*?chromium\.launchPersistentContext/,
  )
})
test('internal status must show both namespace and seccomp enabled', () => {
  const rows = [
    ['Layer 1 Sandbox', 'Namespace'],
    ['PID namespaces', 'Yes'],
    ['Network namespaces', 'Yes'],
    ['Seccomp-BPF sandbox', 'Yes'],
  ]
  const good = 'You are adequately sandboxed.'
  checkInternal(rows, good)
  assert.throws(() => checkInternal(rows, 'You are NOT adequately sandboxed.'))
  for (const [key] of rows) {
    assert.throws(() =>
      checkInternal(
        rows.filter(([k]) => k !== key),
        good,
      ),
    )
    assert.throws(() =>
      checkInternal(
        rows.map(([k, v]) => [k, k === key ? 'No' : v]),
        good,
      ),
    )
  }
  assert.throws(() => checkInternal([['Layer 1 Sandbox', 'SUID'], ...rows.slice(1)], good))
})
test('require process identities, profile, PID/user isolation, no-new-privs and seccomp filter', () => {
  const main = {
    pid: 21,
    uid: 1001,
    label: `${name} (unconfined)`,
    args: [path],
    pids: [21],
    map: '0 0 4294967295',
  }
  const child = {
    ...main,
    pid: 23,
    pids: [23, 3],
    map: '1001 1001 1',
    args: [path, '--type=renderer'],
    nnp: 1,
    seccomp: 2,
    filters: 1,
  }
  const verify = (p, c) => checkEvidence(p, c, name, path, 1001)
  verify(main, child)
  for (const bad of [{ uid: 0 }, { label: `${name}-other` }, { args: [path, '--no-' + 'sandbox'] }])
    assert.throws(() => verify({ ...main, ...bad }, child))
  for (const bad of [
    { uid: 0 },
    { pids: [23] },
    { map: main.map },
    { seccomp: 0 },
    { nnp: 0 },
    { filters: 0 },
    { args: [path] },
    { label: 'unconfined' },
  ])
    assert.throws(() => verify(main, { ...child, ...bad }))
})

test('nonzero exit, command timeout and termination never count as absence or success', () => {
  for (const failure of [
    { status: 1 },
    { status: 4 },
    { status: null, signal: 'SIGTERM' },
    { status: 0, error: { code: 'ETIMEDOUT' } },
  ])
    assert.throws(() => checkedResult('query', { ...failure, stdout: empty }), /query/)
  assert.equal(checkedResult('query', { status: 0, stdout: loaded }), loaded)
})
test('pinned metadata and official CLI plan with bundled ffmpeg mirrors', () => {
  checkVersions()
  checkSource(`  Download url:        https://cdn.playwright.dev/builds/cft/160.0.8195.19/linux64/chrome-linux64.zip
  Download url:        https://cdn.playwright.dev/dbazure/download/playwright/builds/ffmpeg/1011/ffmpeg-linux.zip
  Download fallback 1: https://playwright.download.prss.microsoft.com/dbazure/download/playwright/builds/ffmpeg/1011/ffmpeg-linux.zip
  Download fallback 2: https://cdn.playwright.dev/builds/ffmpeg/1011/ffmpeg-linux.zip`)
})
test('only the dedicated hosted runner can reach preparation', () => {
  const env = {
    GITHUB_ACTIONS: 'true',
    FOODDAY_RUNNER_KIND: 'github-hosted',
    RUNNER_ARCH: 'X64',
    HOME: '/home/runner',
    GITHUB_REPOSITORY: 'xun533772-afk/FoodDay',
    GITHUB_REF: 'refs/heads/test/v020-linux-ci',
    GITHUB_EVENT_NAME: 'push',
    FOODDAY_LIVE: '0',
    FOODDAY_PAGES_SAFE: '1',
    GITHUB_RUN_ID: '52345',
    GITHUB_RUN_ATTEMPT: '1',
  }
  assert.equal(runnerOnly('linux', 1001, env).name, name)
  assert.throws(() => runnerOnly('win32', 1001, env))
  for (const override of [
    { GITHUB_REF: 'refs/heads/main' },
    { GITHUB_RUN_ATTEMPT: '2' },
    { FOODDAY_LIVE: '1' },
    { FOODDAY_RUNNER_KIND: 'self-hosted' },
    { GITHUB_EVENT_NAME: 'workflow_dispatch' },
  ])
    assert.throws(() => runnerOnly('linux', 1001, { ...env, ...override }))
})

test('loopback only; a lookalike or non-local fixture cannot fall through to the network', () => {
  for (const address of ['http://127.0.0.1:9000/FoodDay/', 'http://localhost:123/probe'])
    assert.equal(isLocalRequest(address), true)
  for (const address of [
    'https://fixture.supabase.co/',
    'http://localhost.invalid/',
    'http://127.0.0.1@external.invalid/',
    'file:///tmp/test',
    'https://localhost/',
  ])
    assert.equal(isLocalRequest(address), false)
})
test('signals and query errors after exclusive add still attempt scoped cleanup once', async () => {
  const calls = []
  await assert.rejects(
    withProfile(
      name,
      (action) => {
        calls.push(action)
        if (action === 'query' && calls.length > 1) throw Error('query timeout')
        return empty
      },
      () => assert.fail('tests must not start'),
      () => {},
    ),
    /query timeout/,
  )
  assert.deepEqual(calls, ['query', 'add', 'query', 'remove', 'query'])
  const cancelled = simulation([empty, loaded, empty], null, async () => {
    throw Error('cancelled')
  })
  await assert.rejects(cancelled.done, /cancelled/)
  assert.deepEqual(cancelled.calls, ['query', 'add', 'query', 'test', 'remove', 'query'])
})
