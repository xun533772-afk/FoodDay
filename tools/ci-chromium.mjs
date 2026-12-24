import { createHash } from 'node:crypto'
import { createReadStream, lstatSync, readFileSync, realpathSync } from 'node:fs'
import { posix } from 'node:path'

const version = '1.66.0'
export const chromeVersion = '160.0.8195.19'
const revision = '1259'
const packageIntegrity =
  'sha512-VjAtmvoI0E5oNYeas7l4sVNybr2Q0fW67YLQGdXQgYvG4YV2DivtSDRaKnVuJuRYhqE6lBs/Mbq7B0FELupSjA=='
const official = `https://cdn.playwright.dev/builds/cft/${chromeVersion}/linux64/chrome-linux64.zip`

export function requireSafe(condition, reason) {
  if (!condition) throw new Error(`BLOCKED: ${reason}`)
}

export function identity(id, attempt) {
  requireSafe(
    typeof id === 'string' && /^[1-9][0-9]{0,19}$/.test(id) && attempt === '1',
    'invalid run or retry',
  )
  return { name: `foodday-playwright-chromium-${id}-1`, root: `/home/runner/foodday-ci-${id}-1` }
}
export function runnerOnly(platform, uid, env) {
  requireSafe(platform === 'linux' && Number.isInteger(uid) && uid > 0, 'non-root Linux required')
  requireSafe(
    env.GITHUB_ACTIONS === 'true' &&
      env.FOODDAY_RUNNER_KIND === 'github-hosted' &&
      env.RUNNER_ARCH === 'X64' &&
      env.HOME === '/home/runner' &&
      env.GITHUB_REPOSITORY === 'xun533772-afk/FoodDay' &&
      env.GITHUB_REF === 'refs/heads/test/v020-linux-ci' &&
      env.GITHUB_EVENT_NAME === 'push' &&
      env.FOODDAY_LIVE === '0' &&
      env.FOODDAY_PAGES_SAFE === '1' &&
      !env.BROWSER_CHANNEL,
    'unexpected runner, ref or live configuration',
  )
  return identity(env.GITHUB_RUN_ID, env.GITHUB_RUN_ATTEMPT)
}
export function currentRun() {
  const run = runnerOnly(process.platform, process.getuid?.(), process.env)
  requireSafe(
    process.arch === 'x64' && process.env.PLAYWRIGHT_BROWSERS_PATH === run.root,
    'wrong installation root or architecture',
  )
  return run
}
export function browserPath(root) {
  return `${root}/chromium-${revision}/chrome-linux64/chrome`
}
export function profileText(id, attempt) {
  const { name, root } = identity(id, attempt)
  return `abi <abi/4.0>,
include <tunables/global>

profile ${name} ${browserPath(root)} flags=(unconfined) {
  userns,
}
`
}
export function checkSource(plan) {
  const urls = plan
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^Download (url|fallback)/.test(l))
    .map((l) => l.split(/:\s+/)[1])
  requireSafe(
    urls[0] === official &&
      urls.filter((u) => u?.includes('chrome-linux64.zip')).length === 1 &&
      urls
        .slice(1)
        .every((u) =>
          /^https:\/\/(?:cdn\.playwright\.dev|playwright\.download\.prss\.microsoft\.com)\/(?:dbazure\/download\/playwright\/)?builds\/ffmpeg\/\d+\/ffmpeg-linux\.zip$/.test(
            u,
          ),
        ),
    'unexpected download plan',
  )
}
export function checkVersions() {
  const json = (p) => JSON.parse(readFileSync(p, 'utf8'))
  const lock = readFileSync('pnpm-lock.yaml', 'utf8').replaceAll('\r\n', '\n')
  const pkg = new URL(import.meta.resolve('playwright-core/package.json'))
  const browser = json(new URL('browsers.json', pkg)).browsers.find((b) => b.name === 'chromium')
  requireSafe(
    json('package.json').devDependencies['playwright-core'] === version &&
      json(pkg).version === version &&
      lock.includes(
        `\n  playwright-core@${version}:\n    resolution: {integrity: ${packageIntegrity}}`,
      ) &&
      browser?.revision === revision &&
      browser.browserVersion === chromeVersion &&
      !browser.revisionOverrides?.['ubuntu24.04-x64'],
    'Playwright package, lock or browser pin drift',
  )
}
export function checkPath(path, root, uid, inspect = lstatSync, real = realpathSync.native) {
  requireSafe(
    /^\/home\/runner\/foodday-ci-[1-9][0-9]{0,19}-1$/.test(root) &&
      uid > 0 &&
      path === browserPath(root) &&
      real(path) === path,
    'wrong executable or realpath',
  )
  for (let p = path; ; p = posix.dirname(p)) {
    const s = inspect(p)
    requireSafe(
      !s.isSymbolicLink() &&
        s.uid === (p === '/' || p === '/home' ? 0 : uid) &&
        !(s.mode & 0o6022) &&
        (s.mode & 0o100) !== 0,
      `unsafe owner, permissions or link at ${p}`,
    )
    requireSafe(
      p === path ? s.isFile() && s.nlink === 1 : s.isDirectory(),
      `unexpected file type or link count at ${p}`,
    )
    if (p === '/') break
  }
}
export async function fingerprint(path, root) {
  checkPath(path, root, process.getuid())
  const key = () => {
    const s = lstatSync(path, { bigint: true })
    return [s.dev, s.ino, s.size, s.ctimeNs].join(':')
  }
  const before = key()
  const hash = createHash('sha256')
  for await (const bytes of createReadStream(path)) hash.update(bytes)
  requireSafe(key() === before, 'executable changed while reading')
  return `${before}:${hash.digest('hex')}`
}
export async function verifyLaunch(path) {
  const { root } = currentRun()
  requireSafe(
    process.env.TMPDIR === `${root}/tmp` &&
      (await fingerprint(path, root)) === process.env.FOODDAY_CHROME_ID,
    'browser identity changed or unsafe temporary path',
  )
}
