import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { createInterface } from 'node:readline'
import {
  browserPath,
  checkSource,
  checkVersions,
  currentRun,
  fingerprint,
  profileText,
  requireSafe,
} from './ci-chromium.mjs'

// No truthiness or text search: absence only exists in a successfully decoded profile map.
export function checkStatus(text, name) {
  let result
  try {
    result = JSON.parse(text)
  } catch {
    throw Error('aa-status: invalid JSON')
  }
  const map = result?.profiles
  requireSafe(
    map &&
      typeof map === 'object' &&
      !Array.isArray(map) &&
      Object.values(map).every((v) => typeof v === 'string' && v.length > 0),
    'aa-status: invalid profiles schema',
  )
  if (!Object.hasOwn(map, name)) return false
  requireSafe(map[name] === 'unconfined', 'aa-status: unexpected profile mode')
  return true
}

export async function withProfile(name, run, tests, log = console.log) {
  function expect(stage, expected) {
    log(`profile_query=${stage} name=${name}`)
    const found = checkStatus(run('query'), name)
    log(`profile_${stage}=${found ? 'present' : 'absent'}`)
    requireSafe(found === expected, `profile ${stage}: ${expected ? 'missing' : 'already present'}`)
  }
  expect('before_add', false)
  // Only this invocation's successful exclusive add can enter the cleanup region.
  // Never infer ownership from a name, an environment variable or a leftover file.
  run('add')
  const errors = []
  try {
    log('profile_add=PASS')
    expect('after_add', true)
    await tests()
  } catch (e) {
    errors.push(e)
  } finally {
    try {
      run('remove')
      log('profile_remove=PASS')
    } catch (e) {
      errors.push(e)
    }
    try {
      expect('after_remove', false)
    } catch (e) {
      errors.push(e)
    }
  }
  if (errors.length) throw Error(errors.map((e) => e.message).join('; '))
}

const read = (p) => readFileSync(p, 'utf8').trim()
export function checkedResult(label, r) {
  requireSafe(
    !r.error && r.status === 0 && !r.signal,
    `${label}: exit=${r.status} signal=${r.signal || 'none'} error=${r.error?.code || 'none'}`,
  )
  return r.stdout
}
function privileged(profile) {
  const options = {
    query: ['/usr/sbin/aa-status', '--json'],
    add: ['/usr/sbin/apparmor_parser', '-a', '-K'],
    remove: ['/usr/sbin/apparmor_parser', '-R', '-K'],
    preflight: ['/usr/bin/true'],
  }
  return (action) => {
    const argv = options[action]
    console.log(`policy_command=${action}`)
    // No workspace path is passed to root. The fixed profile is supplied via stdin.
    const r = spawnSync('/usr/bin/sudo', ['-n', ...argv], {
      cwd: '/',
      encoding: 'utf8',
      timeout: 10000,
      maxBuffer: 8 * 1024 * 1024,
      env: { PATH: '/usr/sbin:/usr/bin:/sbin:/bin', LANG: 'C' },
      input: action === 'add' || action === 'remove' ? profile : '',
    })
    if (r.stderr && action !== 'query')
      console.error(
        `policy_${action}_diagnostic=${r.stderr.replace(/[^A-Za-z0-9 .,():_/-]/g, ' ').slice(0, 300)}`,
      )
    return checkedResult(`policy ${action}`, r)
  }
}
function install(root) {
  checkVersions()
  requireSafe(
    read('node_modules/playwright-core/package.json') ===
      read(new URL(import.meta.resolve('playwright-core/package.json'))),
    'local CLI package mismatch',
  )
  const args = ['node_modules/playwright-core/cli.js', 'install', '--no-shell', 'chromium']
  // A fresh directory, no Playwright/NPM mirrors, inherited proxy, alternative CA or TLS flags.
  const env = {
    HOME: '/home/runner',
    PATH: '/usr/bin:/bin',
    PLAYWRIGHT_BROWSERS_PATH: root,
    CI: 'true',
  }
  const options = { env, encoding: 'utf8', timeout: 180000 }
  const plan = checkedResult(
    'Playwright dry-run',
    spawnSync(process.execPath, [...args, '--dry-run'], options),
  )
  checkSource(plan)
  console.log('download_plan=official playwright-core=1.66.0 revision=1259')
  checkedResult(
    'Playwright install',
    spawnSync(process.execPath, args, { ...options, stdio: 'inherit' }),
  )
}

// One process owns the profile for its full lifetime, including ordinary cancellation.
let stopped = false
let group
let termination
function cancel() {
  stopped = true
  if (group) {
    try {
      process.kill(-group, 'SIGTERM')
      const target = group
      termination ??= setTimeout(() => {
        if (group === target)
          try {
            process.kill(-target, 'SIGKILL')
          } catch (e) {
            if (e.code !== 'ESRCH') console.error('test_group_timeout=FAILED')
          }
      }, 3000)
    } catch (e) {
      if (e.code !== 'ESRCH') console.error('test_group_signal=FAILED')
    }
  }
}
async function runStage(label, program, args, env) {
  requireSafe(!stopped, 'cancelled')
  console.log(`::group::${label}`)
  const deadline = setTimeout(
    () => {
      console.error(`${label}: timeout`)
      cancel()
    },
    args.includes('test:browser') ? 900000 : 90000,
  )
  try {
    const child = spawn(program, args, {
      env,
      detached: true,
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    group = child.pid
    const lines = createInterface({ input: child.stdout })
    let summary = false
    let passed = false
    lines.on('line', (line) => {
      console.log(line)
      if (/^# skipped 0$/.test(line.trim())) summary = true
      if (/^# pass [1-9][0-9]*$/.test(line.trim())) passed = true
    })
    const code = await new Promise((resolve, reject) => {
      child.once('error', reject)
      child.once('close', resolve)
    })
    requireSafe(!stopped && code === 0, `${label}: exit=${code}, cancelled=${stopped}`)
    if (program === 'pnpm')
      requireSafe(summary && passed, `${label}: missing test summary or skipped cases`)
    console.log(`${label}=PASS`)
  } finally {
    clearTimeout(deadline)
    clearTimeout(termination)
    group = undefined
    console.log('::endgroup::')
  }
}
function checkResiduals(root) {
  const pids = []
  for (const pid of readdirSync('/proc').filter((p) => /^\d+$/.test(p))) {
    try {
      const args = read(`/proc/${pid}/cmdline`).split('\0')
      if (
        args.some(
          (a) => a.startsWith(`${root}/chromium-`) || a.startsWith(`--user-data-dir=${root}/tmp/`),
        )
      )
        pids.push(pid)
    } catch (e) {
      if (e.code === 'EACCES' && statSync(`/proc/${pid}`).uid !== process.getuid()) continue
      if (!['ESRCH', 'ENOENT'].includes(e.code)) throw e
    }
  }
  const left = readdirSync(`${root}/tmp`).filter(
    (p) => p.startsWith('foodday-') || p.startsWith('playwright'),
  )
  console.log(`residual_browser_pids=${pids.join(',') || 'none'} residual_profiles=${left.length}`)
  requireSafe(!pids.length && !left.length, 'browser or temporary directory residual')
}
async function main() {
  const { root, name } = currentRun()
  const path = browserPath(root)
  const event = JSON.parse(read(process.env.GITHUB_EVENT_PATH))
  requireSafe(
    event.repository?.private === false &&
      event.before === '9f16581b46dd70ec82d145857f01d0d5c6f66604' &&
      event.after === process.env.GITHUB_SHA &&
      event.forced === false,
    'unexpected event',
  )
  requireSafe(
    /^VERSION_ID="24\.04"$/m.test(read('/etc/os-release')) &&
      /^ID=ubuntu$/m.test(read('/etc/os-release')),
    'wrong OS',
  )
  requireSafe(
    read('/sys/module/apparmor/parameters/enabled') === 'Y' &&
      read('/proc/sys/kernel/apparmor_restrict_unprivileged_userns') === '1' &&
      Number(read('/proc/sys/user/max_user_namespaces')) > 0 &&
      read('/proc/sys/kernel/unprivileged_userns_clone') === '1',
    'unexpected AppArmor or userns preconditions',
  )
  console.log(
    `image=${process.env.ImageVersion} kernel=${read('/proc/sys/kernel/osrelease')} uid=${process.getuid()} apparmor=enabled userns_restricted=1`,
  )
  process.on('SIGINT', cancel)
  process.on('SIGTERM', cancel)
  mkdirSync(root, { mode: 0o700 })
  try {
    mkdirSync(`${root}/tmp`, { mode: 0o700 })
    install(root)
    const { chromium } = await import('playwright-core')
    requireSafe(chromium.executablePath() === path, 'Playwright path mismatch')
    const baseline = await fingerprint(path, root)
    console.log(`chromium=${path} sha256_observed=${baseline.split(':').at(-1)}`)
    const profile = profileText(process.env.GITHUB_RUN_ID, process.env.GITHUB_RUN_ATTEMPT)
    console.log(`profile_generated=${name}`)
    const run = privileged(profile)
    requireSafe(!stopped, 'cancelled before policy')
    run('preflight')
    requireSafe(
      (await fingerprint(path, root)) === baseline && !stopped,
      'identity changed or cancelled before add',
    )
    const env = {
      ...Object.fromEntries(
        [
          'HOME',
          'PATH',
          'CI',
          'LANG',
          'GITHUB_ACTIONS',
          'FOODDAY_RUNNER_KIND',
          'RUNNER_ARCH',
          'GITHUB_REPOSITORY',
          'GITHUB_REF',
          'GITHUB_EVENT_NAME',
          'GITHUB_RUN_ID',
          'GITHUB_RUN_ATTEMPT',
          'FOODDAY_LIVE',
          'FOODDAY_PAGES_SAFE',
          'PLAYWRIGHT_BROWSERS_PATH',
          'PNPM_HOME',
        ]
          .filter((k) => process.env[k])
          .map((k) => [k, process.env[k]]),
      ),
      TMPDIR: `${root}/tmp`,
      FOODDAY_BROWSER_EXECUTABLE: path,
      FOODDAY_CHROME_ID: baseline,
    }
    await withProfile(name, run, async () => {
      try {
        await runStage(
          'Single Chromium sandbox probe',
          process.execPath,
          ['tools/chromium-sandbox-probe.mjs'],
          env,
        )
        await runStage('Browser-dependent probe', 'pnpm', ['test:browser:probe'], env)
        await runStage('Serial guest browser regression', 'pnpm', ['test:browser'], env)
        requireSafe(
          (await fingerprint(path, root)) === baseline,
          'final executable identity mismatch',
        )
      } catch (error) {
        console.error(`browser_stage_failed: ${error.message}`)
        throw error
      } finally {
        checkResiduals(root)
      }
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
    console.log('private_install_and_temp_cleanup=completed')
  }
}
if (import.meta.main) await main()
