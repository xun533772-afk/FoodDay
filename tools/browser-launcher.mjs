import { randomUUID } from 'node:crypto'
import { existsSync, realpathSync, statSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join, normalize, relative, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { verifyLaunch } from './ci-chromium.mjs'

const dailyBrowserRoots = [
  join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome'),
  join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Edge'),
  join(process.env.PROGRAMFILES || '', 'Google', 'Chrome'),
  join(process.env['PROGRAMFILES(X86)'] || '', 'Google', 'Chrome'),
  join(process.env.PROGRAMFILES || '', 'Microsoft', 'Edge'),
  join(process.env['PROGRAMFILES(X86)'] || '', 'Microsoft', 'Edge'),
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge',
  '/opt/google/chrome',
  '/opt/microsoft/msedge',
]

const dailyProfileRoots = [
  join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'User Data'),
  join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Edge', 'User Data'),
  join(process.env.HOME || '', '.config', 'google-chrome'),
  join(process.env.HOME || '', '.config', 'microsoft-edge'),
]

function isWithin(candidate, root) {
  if (!root) return false
  const target = normalize(resolve(candidate))
  const parent = normalize(resolve(root))
  const rel = relative(parent, target)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${requireSeparator()}`))
}

function requireSeparator() {
  return process.platform === 'win32' ? '\\' : '/'
}

function redactPath(value) {
  if (!value) return value
  const userProfile = process.env.USERPROFILE
  const temp = tmpdir()
  return value
    .replace(userProfile ? new RegExp(`^${escapeRegExp(userProfile)}`, 'i') : /$^/, '%USERPROFILE%')
    .replace(new RegExp(`^${escapeRegExp(temp)}`, 'i'), '%TEMP%')
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function configuredExecutable() {
  const value = process.env.FOODDAY_BROWSER_EXECUTABLE?.trim()
  if (!value) return null
  if (!isAbsolute(value))
    throw new Error('BLOCKED: FOODDAY_BROWSER_EXECUTABLE must be an absolute path.')
  const executablePath = resolve(value)
  assertSafeExecutablePath(executablePath)
  if (!existsSync(executablePath) || !statSync(executablePath).isFile())
    throw new Error(
      `BLOCKED: configured browser executable does not exist: ${redactPath(executablePath)}`,
    )
  return executablePath
}

function pathVariants(candidate) {
  const variants = [normalize(resolve(candidate))]
  try {
    variants.push(normalize(realpathSync.native(candidate)))
  } catch {
    // A missing path is still checked lexically; existing paths additionally use realpath.
  }
  return [...new Set(variants)]
}

export function assertSafeExecutablePath(executablePath) {
  const candidates = pathVariants(executablePath)
  const roots = dailyBrowserRoots.flatMap(pathVariants)
  const profileRoots = dailyProfileRoots.flatMap(pathVariants)
  if (candidates.some((candidate) => roots.some((root) => isWithin(candidate, root))))
    throw new Error(
      `BLOCKED: the configured browser is inside a daily Chrome/Edge installation: ${redactPath(executablePath)}`,
    )
  if (candidates.some((candidate) => profileRoots.some((root) => isWithin(candidate, root))))
    throw new Error(
      `BLOCKED: the configured browser path is inside a daily browser profile: ${redactPath(executablePath)}`,
    )
}

function readBrowserConfigurationStatus() {
  if (process.env.BROWSER_CHANNEL)
    return {
      status: 'BLOCKED',
      reason: 'BROWSER_CHANNEL is not supported; configure FOODDAY_BROWSER_EXECUTABLE instead.',
    }
  if (process.env.FOODDAY_LIVE === '1')
    return {
      status: 'BLOCKED',
      reason: 'FOODDAY_LIVE=1 is not allowed in ordinary browser tests.',
    }
  let executablePath
  try {
    executablePath = configuredExecutable()
  } catch (error) {
    return { status: 'BLOCKED', reason: error instanceof Error ? error.message : String(error) }
  }
  if (!executablePath)
    return {
      status: 'BLOCKED',
      reason: 'FOODDAY_BROWSER_EXECUTABLE is not configured; no browser will be started.',
    }
  try {
    assertSafeExecutablePath(executablePath)
  } catch (error) {
    return { status: 'BLOCKED', reason: error instanceof Error ? error.message : String(error) }
  }
  return { status: 'READY', executablePath: redactPath(executablePath) }
}

export function browserConfigurationStatus() {
  if (process.platform === 'win32')
    return {
      status: 'BLOCKED',
      reason:
        'Windows browser automation is disabled by policy; use GitHub Actions Linux for browser tests.',
    }
  return readBrowserConfigurationStatus()
}

// Used only by no-browser static configuration tests; never used by the launcher.
export function browserConfigurationStatusForStaticCheck() {
  return readBrowserConfigurationStatus()
}
export function isLocalRequest(address) {
  const url = new URL(address)
  return (
    url.protocol === 'http:' &&
    !url.username &&
    !url.password &&
    ['localhost', '127.0.0.1'].includes(url.hostname)
  )
}
export async function launchIsolatedBrowser({ purpose = 'browser-test' } = {}) {
  const configuration = browserConfigurationStatus()
  if (configuration.status !== 'READY')
    throw new Error(`${configuration.status}: ${configuration.reason}`)

  const executablePath = configuredExecutable()
  await verifyLaunch(executablePath)
  const runId = randomUUID()
  const profileRoot = await mkdtemp(join(tmpdir(), 'foodday-playwright-'))
  if (dailyProfileRoots.some((root) => isWithin(profileRoot, root))) {
    await rm(profileRoot, { recursive: true, force: true })
    throw new Error(
      'BLOCKED: the temporary browser profile resolved inside a daily browser profile.',
    )
  }

  const startedAt = new Date().toISOString()
  console.log(
    `[FoodDay browser] run=${runId} purpose=${purpose} started=${startedAt} executable=${redactPath(executablePath)} profile=${redactPath(profileRoot)}`,
  )

  let context
  let denied = 0
  try {
    context = await chromium.launchPersistentContext(profileRoot, {
      executablePath,
      headless: true,
      timeout: 20000,
      locale: 'en-US',
      env: { HOME: process.env.HOME, TMPDIR: tmpdir(), PATH: '/usr/bin:/bin', LANG: 'C.UTF-8' },
      chromiumSandbox: true,
      args: [
        '--disable-sync',
        '--lang=en-US',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
        '--proxy-server=http://127.0.0.1:1',
        '--proxy-bypass-list=localhost;127.0.0.1',
        '--disable-extensions',
        '--disable-background-networking',
        '--disable-component-update',
        '--disable-default-apps',
        '--no-first-run',
        '--no-default-browser-check',
      ],
    })
    console.log(`[FoodDay browser] run=${runId} launch=PASS`)
    // Page fixtures handle synthetic requests before this context-level deny rule.
    await context.route(/^https?:/, (route) => {
      if (isLocalRequest(route.request().url())) return route.continue()
      denied++
      return route.abort('blockedbyclient')
    })
  } catch (error) {
    console.error(`[FoodDay browser] run=${runId} launch_or_setup=FAIL`)
    try {
      await context?.close()
    } finally {
      await rm(profileRoot, { recursive: true, force: true })
      console.log(`[FoodDay browser] run=${runId} temporary_directory_removed=true`)
    }
    throw error
  }

  let closed = false
  return {
    runId,
    profileRoot,
    newPage: (...args) => context.newPage(...args),
    version: () => context.browser()?.version() || 'unknown',
    async close() {
      if (closed) return
      closed = true
      try {
        await context.close()
        console.log(
          `[FoodDay browser] run=${runId} close=PASS unexpected_external_requests=${denied}`,
        )
        if (denied) throw Error('Unexpected external request blocked')
      } finally {
        await rm(profileRoot, { recursive: true, force: true })
        console.log(`[FoodDay browser] run=${runId} temporary_directory_removed=true`)
      }
    },
  }
}

export function assertSafeTemporaryPath(path) {
  if (
    pathVariants(path).some((candidate) =>
      dailyProfileRoots.flatMap(pathVariants).some((root) => isWithin(candidate, root)),
    )
  )
    throw new Error(
      `BLOCKED: temporary path is inside a daily browser profile: ${redactPath(path)}`,
    )
  return true
}

export { redactPath }
