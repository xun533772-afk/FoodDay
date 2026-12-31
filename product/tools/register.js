// Loaded by the generated release shell, never by the development server.
;(() => {
  const base = '/FoodDay/'
  const sw = navigator.serviceWorker
  const build = document.querySelector('meta[name="foodday-build"]')?.content
  if (!sw || !build || !location.pathname.startsWith(base)) return
  let registration, timer, checking = false, switching = false, booted = false
  let lastCheck = 0, lastActivity = Date.now()
  const watched = new WeakSet()
  const report = message => window.dispatchEvent(new CustomEvent('foodday:update', { detail: message }))
  const failed = () => report('更新未完成，已保留当前版本。请稍后重试。')

  function idle() {
    if (!navigator.onLine || document.visibilityState !== 'visible' ||
        Date.now() - lastActivity < 5000 || location.search ||
        /(?:^#|[?&])(?:access_token|code|refresh_token|error)=/.test(location.hash) ||
        document.activeElement?.matches('input, textarea, [contenteditable="true"]')) return false
    const event = new CustomEvent('foodday:idle', { cancelable: true, detail: { ready: false } })
    return window.dispatchEvent(event) && event.detail.ready
  }
  function ask(worker, type, target = build) {
    return new Promise((resolve, reject) => {
      const channel = new MessageChannel()
      const timeout = setTimeout(() => {
        channel.port1.close()
        reject(Error('Worker timeout'))
      }, 15000)
      channel.port1.onmessage = ({ data }) => {
        clearTimeout(timeout)
        channel.port1.close()
        resolve(data)
      }
      worker.postMessage({ type, build: target }, [channel.port2])
    })
  }
  function schedule(delay = 500) {
    clearTimeout(timer)
    timer = setTimeout(() => attempt().catch(failed), delay)
  }
  function defer(message = '新版已就绪，保存并完成同步后会自动更新。') {
    report(message)
    schedule(5000)
  }
  async function attempt() {
    if (!registration || switching) return
    const waiting = registration.waiting
    const worker = waiting || sw.controller
    if (!worker || (!waiting && booted)) return
    switching = true
    try {
      const target = (await ask(worker, 'FD_VERSION')).build
      if (!target) return failed()
      if (!waiting && target === build) {
        if (!document.querySelector('.app-shell .bottom-nav')) return schedule(5000)
        const result = await ask(worker, 'FD_BOOTED')
        booted = result.state === 'booted'
        if (!booted && result.state === 'incomplete') return failed()
        if (!booted) schedule(30000)
        return
      }
      if (!idle()) return defer()
      const result = await ask(worker, waiting ? 'FD_ACTIVATE' : 'FD_VERIFY', target)
      if (result.state === 'other-window') return defer('新版已就绪，请先关闭其他饭饭日记窗口。')
      if (waiting && result.state === 'activating') {
        booted = false
        return schedule(800)
      }
      if (result.state !== 'verified' || worker !== sw.controller) return failed()
      // Check again after the async verification; a form may have opened in the meantime.
      if (!idle()) return defer()
      const marker = 'foodday:pwa:last-reload'
      if (sessionStorage.getItem(marker) === target) return failed()
      sessionStorage.setItem(marker, target)
      location.reload()
    } finally {
      switching = false
    }
  }
  function observe(worker) {
    if (!worker || watched.has(worker)) return
    watched.add(worker)
    const changed = () => {
      if (worker.state === 'installing') report('正在下载并校验静态资源…')
      if (worker.state === 'redundant') failed()
      if (worker.state === 'installed' || worker.state === 'activated') {
        booted = false
        if (worker.state === 'activated') report('当前版本已就绪。')
        schedule()
      }
    }
    worker.addEventListener('statechange', changed)
    changed()
  }
  async function check(manual = false) {
    if (!navigator.onLine) return report('当前离线，联网后自动检查。')
    if (checking) return
    if (registration?.waiting) return schedule()
    if (registration?.installing) return observe(registration.installing)
    if (registration && Date.now() - lastCheck < (manual ? 10000 : 300000)) {
      if (manual) report('刚刚检查过，请稍后再试。')
      return
    }
    lastCheck = Date.now()
    checking = true
    report('正在检查更新…')
    try {
      if (!registration) {
        const existing = await sw.getRegistration(base)
        registration = await sw.register(`${base}sw.js`, { scope: base, updateViaCache: 'none' })
        registration.addEventListener('updatefound', () => observe(registration.installing))
        if (existing && !registration.installing && !registration.waiting) await registration.update()
      } else {
        await registration.update()
      }
      if (registration.installing) observe(registration.installing)
      else if (!registration.waiting) report('已完成检查，暂无新版本。')
      schedule()
    } catch {
      failed()
    } finally {
      checking = false
    }
  }
  for (const name of ['pointerdown', 'keydown', 'input', 'change', 'touchstart', 'scroll']) {
    window.addEventListener(name, () => { lastActivity = Date.now() }, { passive: true, capture: true })
  }
  sw.addEventListener('controllerchange', () => { booted = false; schedule() })
  window.addEventListener('foodday:check', () => check(true))
  window.addEventListener('online', () => {
    const delay = Math.max(0, 10000 - (Date.now() - lastCheck))
    setTimeout(() => { if (navigator.onLine) check(true) }, delay)
    schedule()
  })
  window.addEventListener('pageshow', () => { check(); schedule() })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { check(); schedule() }
  })
  window.addEventListener('load', () => check(), { once: true })
})()
