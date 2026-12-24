import { readFileSync, readlinkSync } from 'node:fs'
import { browserConfigurationStatus, launchIsolatedBrowser } from './browser-launcher.mjs'
import { browserPath, chromeVersion, currentRun, requireSafe } from './ci-chromium.mjs'

export function checkInternal(rows, evaluation) {
  requireSafe(
    evaluation === 'You are adequately sandboxed.',
    'chrome://sandbox: overall assessment failed',
  )
  for (const [label, expected] of [
    ['Layer 1 Sandbox', 'Namespace'],
    ['PID namespaces', 'Yes'],
    ['Network namespaces', 'Yes'],
    ['Seccomp-BPF sandbox', 'Yes'],
  ]) {
    const found = rows.filter(([title]) => title?.toLowerCase() === label.toLowerCase())
    requireSafe(
      found.length === 1 && found[0][1] === expected,
      `chrome://sandbox: missing or inactive ${label}`,
    )
  }
}
function readProcess(pid) {
  requireSafe(Number.isSafeInteger(pid) && pid > 1, 'invalid CDP process ID')
  const read = (file) => readFileSync(`/proc/${pid}/${file}`, 'utf8').trim()
  const status = read('status')
  const values = (key) => {
    const field = status.split('\n').find((line) => line.startsWith(`${key}:`))
    requireSafe(field, `pid ${pid} missing ${key}`)
    return field.split(':')[1].trim().split(/\s+/).map(Number)
  }
  const uids = values('Uid')
  requireSafe(
    uids.length === 4 && uids.every((uid) => uid === process.getuid()),
    'unexpected process credentials',
  )
  return {
    pid,
    uid: uids[0],
    label: read('attr/current'),
    args: read('cmdline').split('\0'),
    pids: values('NSpid'),
    map: read('uid_map'),
    nnp: values('NoNewPrivs')[0],
    seccomp: values('Seccomp')[0],
    filters: values('Seccomp_filters')[0],
  }
}
export function checkEvidence(main, child, name, path, uid) {
  for (const p of [main, child]) {
    requireSafe(
      uid > 0 && p.uid === uid && p.args[0] === path && p.pids[0] === p.pid,
      'unexpected UID, executable or PID',
    )
    requireSafe(
      p.label === name || p.label === `${name} (unconfined)`,
      `pid ${p.pid}: AppArmor mismatch`,
    )
    requireSafe(
      !p.args.some((a) =>
        /^--(?:no-sandbox|disable-(?:namespace-sandbox|seccomp-filter-sandbox|sandbox|renderer-sandbox))(?:=|$)/.test(
          a,
        ),
      ),
      'unsafe switch',
    )
  }
  requireSafe(
    !main.args.some((a) => a.startsWith('--type=')) &&
      child.args.includes('--type=renderer') &&
      main.pid !== child.pid,
    'invalid browser/renderer pair',
  )
  requireSafe(
    child.pids.length > main.pids.length && child.map && main.map && child.map !== main.map,
    'no distinct PID/user namespace evidence',
  )
  requireSafe(
    child.nnp === 1 && child.seccomp === 2 && child.filters > 0,
    'missing renderer no-new-privs or seccomp-BPF',
  )
}
async function probe() {
  const status = browserConfigurationStatus()
  requireSafe(status.status === 'READY', status.reason)
  const { name, root } = currentRun()
  const path = browserPath(root)
  const browser = await launchIsolatedBrowser({ purpose: 'sandbox-evidence' })
  try {
    requireSafe(browser.version() === chromeVersion, 'unexpected browser version')
    const page = await browser.newPage()
    page.setDefaultTimeout(10000)
    await page.goto('chrome://sandbox/')
    await page
      .locator('tr')
      .filter({ hasText: /Seccomp-BPF sandbox/i })
      .first()
      .waitFor()
    const rows = await page
      .locator('tr')
      .evaluateAll((nodes) =>
        nodes.map((row) => Array.from(row.cells, (c) => c.textContent.trim())),
      )
    checkInternal(rows, (await page.locator('#evaluation').innerText()).trim())
    console.log('internal_namespace=Yes internal_seccomp_bpf=Yes')
    const session = await page.context().browser().newBrowserCDPSession()
    const { processInfo } = await session.send('SystemInfo.getProcessInfo')
    const mains = processInfo.filter((p) => p.type === 'browser')
    const renderers = processInfo.filter((p) => p.type === 'renderer')
    requireSafe(mains.length === 1 && renderers.length > 0, 'missing browser or renderer in CDP')
    const main = readProcess(mains[0].id)
    requireSafe(
      readlinkSync(`/proc/${main.pid}/exe`) === path &&
        main.args.includes(`--user-data-dir=${browser.profileRoot}`),
      'process does not own expected executable and profile',
    )
    console.log(`browser_pid=${main.pid} uid=${main.uid} chromium=${chromeVersion}`)
    for (const { id } of renderers) {
      const child = readProcess(id)
      checkEvidence(main, child, name, path, process.getuid())
      console.log(
        `renderer_pid=${id} pid_depth=${child.pids.length} user_map_distinct=true seccomp=${child.seccomp} filters=${child.filters} nnp=${child.nnp} profile=${name} sandbox_switches=safe`,
      )
    }
    await session.detach()
  } finally {
    await browser.close()
  }
  console.log('chromium_sandbox_probe=PASS')
}
if (import.meta.main) await probe()
