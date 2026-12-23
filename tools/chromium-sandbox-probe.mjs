import { randomUUID } from 'node:crypto'
import { existsSync, realpathSync, statSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { chromium } from 'playwright-core'

const configuredPath = process.env.FOODDAY_BROWSER_EXECUTABLE?.trim()
if (!configuredPath) throw new Error('FOODDAY_BROWSER_EXECUTABLE is required for the sandbox probe.')
if (!isAbsolute(configuredPath)) throw new Error('Browser executable path must be absolute.')
if (!existsSync(configuredPath) || !statSync(configuredPath).isFile())
  throw new Error('Browser executable path does not point to a regular file.')
const executablePath = realpathSync.native(resolve(configuredPath))
const cacheRoot = realpathSync.native(join(process.env.HOME || '', '.cache', 'ms-playwright'))
const cacheRelative = relative(cacheRoot, executablePath)
if (cacheRelative === '..' || cacheRelative.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`) || isAbsolute(cacheRelative))
  throw new Error('Browser executable must resolve inside the runner-local Playwright cache.')

const runId = randomUUID()
const profileRoot = await mkdtemp(join(tmpdir(), 'foodday-sandbox-probe-'))
let context
const startedAt = new Date().toISOString()
console.log(`[FoodDay sandbox probe] run=${runId} started=${startedAt} executable=${executablePath}`)
try {
  context = await chromium.launchPersistentContext(profileRoot, {
    executablePath,
    headless: true,
    chromiumSandbox: true,
    args: ['--disable-sync', '--disable-extensions', '--disable-background-networking', '--no-first-run'],
  })
  const version = context.browser()?.version() || 'unknown'
  console.log(`[FoodDay sandbox probe] chromium_version=${version} result=PASS`)
} finally {
  try {
    await context?.close()
  } finally {
    await rm(profileRoot, { recursive: true, force: true })
    console.log(`[FoodDay sandbox probe] run=${runId} closed profile=${profileRoot}`)
  }
}
