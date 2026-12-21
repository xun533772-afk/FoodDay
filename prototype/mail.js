const byId = (id) => document.getElementById(id)
const result = byId('result')
const callback = new URL(location.href)
const pendingKey = 'foodday:phase0:mail'
const callbackPathForLocation = () => location.pathname === '/' ? '/' : '/phase0-mail/'
const redirectToForLocation = () => `${location.origin}${callbackPathForLocation()}`
let config, recoveryToken
const notify = (message, failed = false) => {
  result.textContent = message
  result.classList.toggle('error', failed)
}
const modes = {
  login: ['邮箱登录', '使用已确认的测试账号登录。验证成功后会自动退出。'],
  signup: [
    '注册测试账号',
    '请使用本人控制的非团队邮箱。注册会创建测试账号，并通过 QQ 邮箱发送验证邮件。',
  ],
  recover: ['找回密码', '输入已注册的测试邮箱。打开重置邮件中的链接后才能设置新密码。'],
}
function showMode(kind) {
  const [title, hint] = modes[kind]
  byId('heading').textContent = title
  byId('normal').hidden = false
  byId('waiting').hidden = true
  byId('reset').hidden = true
  byId('password').value = ''
  byId('passwordGroup').hidden = kind === 'recover'
  for (const id of Object.keys(modes)) byId(id).hidden = id !== kind
  byId('toSignup').hidden = byId('toRecover').hidden = kind !== 'login'
  byId('toLogin').hidden = kind === 'login'
  notify(hint)
}
function showWaiting(kind, accepted) {
  const reset = kind === 'recover'
  byId('heading').textContent = reset ? '请查收重置邮件' : '请查收注册验证邮件'
  byId('normal').hidden = true
  byId('waiting').hidden = false
  const prefix = accepted ? (reset ? '重置请求已受理。' : '注册请求已受理。') : ''
  notify(
    prefix +
      (reset
        ? '请打开重置邮件中的链接，在新页面更新密码。'
        : '请打开注册验证邮件中的链接，确认邮箱后再登录。'),
  )
}
byId('toLogin').onclick = byId('backToLogin').onclick = () => showMode('login')
byId('toSignup').onclick = () => showMode('signup')
byId('toRecover').onclick = () => showMode('recover')
const encode = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
const digest = async (text) =>
  encode(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))))

async function auth(path, body, token, method = 'POST') {
  const headers = { apikey: config.key, 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const response = await fetch(`${config.origin}/auth/v1/${path}`, {
    method,
    headers,
    body: JSON.stringify(body),
    redirect: 'error',
    credentials: 'omit',
    cache: 'no-store',
    signal: AbortSignal.timeout(18000),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const code = data?.error_code
    const messages = {
      email_not_confirmed: '邮箱尚未确认，登录被拒绝。',
      invalid_credentials: '邮箱或测试密码错误。',
      weak_password: '请提高测试密码强度。',
      same_password: '请使用不同的新密码。',
      unexpected_failure: '服务端异常，请检查 Supabase Auth 日志。',
      session_not_found: '本次会话已失效，请重新开始。',
      flow_state_expired: '验证请求已过期，请重新开始。',
      bad_code_verifier: '链接与本机请求不匹配，请在原浏览器打开最新邮件。',
      otp_expired: '邮件链接已过期或已使用。',
    }
    const detail =
      response.status === 429
        ? '已触发发送或请求限流，请稍后再试。'
        : Object.hasOwn(messages, code)
          ? messages[code]
          : '请求失败，请检查 Auth 日志。'
    const safeCode = /^[a-z][a-z_]{1,48}$/.test(code ?? '') ? ` · ${code}` : ''
    throw new Error(`HTTP ${response.status}${safeCode} · ${detail}`)
  }
  return data
}
async function run(step, action) {
  const buttons = document.querySelectorAll('button')
  for (const button of buttons) button.disabled = true
  notify(`正在${step}，请稍候…`)
  try {
    await action()
  } catch (error) {
    if (error.message?.startsWith('HTTP ')) return notify(`${step}失败 · ${error.message}`, true)
    if (step === '更新密码')
      return notify('无法确认密码是否更新。请另开登录页验证新密码，暂勿重复提交。', true)
    notify(`${step}未完成，请检查网络和浏览器存储。发信超时请先查收邮件。`, true)
  } finally {
    for (const button of buttons) button.disabled = false
  }
}
async function verifySession(session, emailHash, recover = false) {
  const token = session?.access_token
  if (!token) throw Error('Session missing')
  try {
    const user = await auth('user', undefined, token, 'GET')
    if (!user?.email_confirmed_at || (await digest(user.email.toLowerCase())) !== emailHash)
      throw Error('Identity mismatch')
    if (recover) recoveryToken = token
  } finally {
    if (!recoveryToken) await auth('logout?scope=local', undefined, token)
  }
}
async function submit(kind) {
  const field = byId('email'),
    pwd = byId('password')
  if (!field.reportValidity() || (kind !== 'recover' && !pwd.reportValidity())) return
  const email = field.value.trim().toLowerCase()
  const password = pwd.value
  pwd.value = ''
  await run({ login: '登录', signup: '注册', recover: '发送重置邮件' }[kind], async () => {
    const emailHash = await digest(email)
    if (kind === 'login') {
      const session = await auth('token?grant_type=password', { email, password })
      await verifySession(session, emailHash)
      return notify('登录验证通过，已退出本次测试会话。')
    }
    const verifier = encode(crypto.getRandomValues(new Uint8Array(32)))
    const body = { email, code_challenge: await digest(verifier), code_challenge_method: 's256' }
    if (kind === 'signup') body.password = password
    const current = JSON.stringify({ kind, verifier, emailHash, time: Date.now() })
    const previous = localStorage.getItem(pendingKey)
    localStorage.setItem(pendingKey, current)
    try {
      const data = await auth(
        `${kind}?redirect_to=${encodeURIComponent(redirectToForLocation())}`,
        body,
      )
      if (kind === 'signup' && data?.access_token) {
        await auth('logout?scope=local', undefined, data.access_token)
        localStorage.removeItem(pendingKey)
        return notify('注册直接返回会话，请检查邮箱确认设置。', true)
      }
      showWaiting(kind, true)
    } catch (error) {
      if (error.message?.startsWith('HTTP ') && localStorage.getItem(pendingKey) === current) {
        if (previous) localStorage.setItem(pendingKey, previous)
        else localStorage.removeItem(pendingKey)
      }
      throw error
    }
  })
}
for (const kind of ['signup', 'login', 'recover']) byId(kind).onclick = () => submit(kind)
byId('update').onclick = () => {
  const field = byId('replacement')
  if (!recoveryToken || !field.reportValidity()) return
  const password = field.value
  field.value = ''
  run('更新密码', async () => {
    await auth('user', { password }, recoveryToken, 'PUT')
    const token = recoveryToken
    recoveryToken = undefined
    showMode('login')
    try {
      await auth('logout?scope=local', undefined, token)
    } catch {
      return notify('密码已更新，但退出未确认，请关闭此页。', true)
    }
    notify('密码已更新，请分别验证旧密码失败、新密码登录成功。')
  })
}
await run('验证邮件链接', async () => {
  const callbackPath = callbackPathForLocation()
  const configPath = callbackPath === '/' ? '/config.json' : '/phase0-mail/config.json'
  config = await (await fetch(configPath, { cache: 'no-store', credentials: 'omit' })).json()
  history.replaceState(null, '', callbackPath)
  showMode('login')
  const fragment = new URLSearchParams(callback.hash.slice(1))
  if ((callback.searchParams.get('error_code') || fragment.get('error_code')) === 'otp_expired')
    return notify('邮件链接已过期或已使用，请重新发起请求。', true)
  if (callback.hash || callback.searchParams.has('error'))
    return notify('回调异常或链接已失效，请检查链接和回调配置。', true)
  const code = callback.searchParams.get('code')
  const pending = JSON.parse(localStorage.getItem(pendingKey) || 'null')
  if (pending && Date.now() - pending.time > 3600000) localStorage.removeItem(pendingKey)
  if (!code) {
    if (pending?.kind === 'recover' && Date.now() - pending.time <= 3600000)
      showWaiting('recover', false)
    return
  }
  if (!pending || Date.now() - pending.time > 3600000)
    return notify('没有匹配的本机请求，请使用发起请求的浏览器。链接可能已使用或过期。', true)
  const session = await auth('token?grant_type=pkce', {
    auth_code: code,
    code_verifier: pending.verifier,
  })
  localStorage.removeItem(pendingKey)
  await verifySession(session, pending.emailHash, pending.kind === 'recover')
  if (recoveryToken) {
    byId('normal').hidden = true
    byId('heading').textContent = '设置新密码'
    byId('reset').hidden = false
    notify('重置链接已验证，请设置新密码。完成前请勿刷新此页。')
  } else notify('邮箱已确认，本次会话已退出。请用刚才的测试邮箱和密码验证登录。')
})
