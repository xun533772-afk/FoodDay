import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  assertSafeExecutablePath,
  browserConfigurationStatus,
  browserConfigurationStatusForStaticCheck,
} from '../tools/browser-launcher.mjs'

function withEnvironment(changes, callback) {
  const previous = new Map()
  for (const [name, value] of Object.entries(changes)) {
    previous.set(name, process.env[name])
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  }
  try {
    return callback()
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  }
}

function statusFor(executablePath, extra = {}) {
  return withEnvironment(
    {
      FOODDAY_BROWSER_EXECUTABLE: executablePath,
      BROWSER_CHANNEL: undefined,
      FOODDAY_LIVE: undefined,
      ...extra,
    },
    () => browserConfigurationStatusForStaticCheck(),
  )
}

function dailyProfileCandidates() {
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || 'C:\\Users\\Current\\AppData\\Local'
    return [
      `${localAppData}\\Google\\Chrome\\User Data\\PotentiallyMissing\\chrome.exe`,
      `${localAppData}\\Microsoft\\Edge\\User Data\\PotentiallyMissing\\msedge.exe`,
    ]
  }
  const home = process.env.HOME || homedir()
  return [
    join(home, '.config', 'google-chrome', 'PotentiallyMissing', 'chrome'),
    join(home, '.config', 'microsoft-edge', 'PotentiallyMissing', 'msedge'),
  ]
}

function dailyInstallationCandidates() {
  if (process.platform === 'win32') {
    return [
      `${process.env.ProgramFiles || 'C:\\Program Files'}\\Google\\Chrome\\Application\\chrome.exe`,
      `${process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'}\\Google\\Chrome\\Application\\chrome.exe`,
      `${process.env.ProgramFiles || 'C:\\Program Files'}\\Microsoft\\Edge\\Application\\msedge.exe`,
      `${process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'}\\Microsoft\\Edge\\Application\\msedge.exe`,
    ]
  }
  return ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium']
}

test('Windows browser automation is blocked by default', () => {
  const status = browserConfigurationStatus()
  if (process.platform === 'win32') {
    assert.equal(status.status, 'BLOCKED')
    assert.match(status.reason, /Windows browser automation is disabled/)
  }
})

test('browser launcher blocks missing configuration without starting a browser', () => {
  const status = statusFor(undefined)
  assert.equal(status.status, 'BLOCKED')
  assert.match(status.reason, /FOODDAY_BROWSER_EXECUTABLE/)
})

test('browser launcher rejects the legacy Chrome channel', () => {
  const status = statusFor(undefined, { BROWSER_CHANNEL: 'chrome' })
  assert.equal(status.status, 'BLOCKED')
  assert.match(status.reason, /BROWSER_CHANNEL/)
})

test('browser launcher rejects live mode for ordinary tests', () => {
  const status = statusFor(undefined, { FOODDAY_LIVE: '1' })
  assert.equal(status.status, 'BLOCKED')
  assert.match(status.reason, /FOODDAY_LIVE/)
})

test('browser launcher rejects platform-specific daily Chrome and Edge installation paths', () => {
  for (const candidate of dailyInstallationCandidates()) {
    const status = statusFor(candidate)
    assert.equal(status.status, 'BLOCKED')
    assert.match(status.reason, /daily Chrome\/Edge installation/)
  }
})

test('browser launcher rejects platform-specific daily Chrome and Edge profile paths', () => {
  for (const candidate of dailyProfileCandidates()) {
    const status = statusFor(candidate)
    assert.equal(status.status, 'BLOCKED')
    assert.match(status.reason, /daily Chrome\/Edge installation|daily browser profile/)
  }
})

test('browser launcher rejects a missing independent executable', () => {
  const candidate = join(process.cwd(), 'missing-independent-browser.exe')
  const status = statusFor(candidate)
  assert.equal(status.status, 'BLOCKED')
  assert.match(status.reason, /does not exist/)
})

test('browser launcher explicitly enables Chromium sandbox and never adds no-sandbox', () => {
  const source = readFileSync(new URL('../tools/browser-launcher.mjs', import.meta.url), 'utf8')
  assert.match(source, /chromiumSandbox:\s*true/)
  assert.doesNotMatch(source, /--no-sandbox/)
  for (const candidate of dailyProfileCandidates()) {
    assert.throws(
      () => assertSafeExecutablePath(candidate),
      /daily Chrome\/Edge installation|daily browser profile/,
    )
  }
})