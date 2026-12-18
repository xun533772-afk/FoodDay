const byId = (id) => document.getElementById(id)
const result = byId('result')
let config

async function api(path, { token, method = 'GET', body, prefer } = {}) {
  const headers = { apikey: config.key }
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (prefer) headers.Prefer = prefer
  const response = await fetch(`${config.url}/rest/v1/${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })
  const text = await response.text()
  let data
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = null
  }
  return { status: response.status, data }
}
async function signIn(email, password) {
  const response = await fetch(`${config.url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: config.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })
  const session = await response.json().catch(() => null)
  if (!response.ok || !session?.access_token || !session.user?.id)
    throw Error(`账号登录失败（HTTP ${response.status}）`)
  return { token: session.access_token, id: session.user.id }
}
const filter = (runId, ownerId) =>
  `foodday_p0_cloud_probe?run_id=eq.${runId}&owner_id=eq.${ownerId}`
function report(lines) {
  result.textContent = lines.join('\n')
}

byId('run').onclick = async () => {
  const button = byId('run')
  const fields = ['email-a', 'password-a', 'email-b', 'password-b'].map(byId)
  if (fields.some((field) => !field.value)) {
    report(['请填写两个测试账号后再运行。'])
    return
  }
  button.disabled = true
  let a, b, runId
  const lines = ['正在验证；只显示步骤状态和 HTTP 结果，不显示账号或令牌。']
  report(lines)
  try {
    config = await (await fetch('/config', { cache: 'no-store' })).json()
    const emailA = fields[0].value.trim(),
      passwordA = fields[1].value
    const emailB = fields[2].value.trim(),
      passwordB = fields[3].value
    a = await signIn(emailA, passwordA)
    fields[1].value = ''
    b = await signIn(emailB, passwordB)
    fields[3].value = ''
    if (a.id === b.id) throw Error('账号 A、B 对应同一身份，请提供两个独立测试账号。')
    lines.push('PASS：两个测试账号登录成功，身份不同。')
    runId = crypto.randomUUID()

    for (const [label, actor] of [
      ['A', a],
      ['B', b],
    ]) {
      const inserted = await api('foodday_p0_cloud_probe', {
        token: actor.token,
        method: 'POST',
        prefer: 'return=representation',
        body: { run_id: runId, note: `owner-${label}` },
      })
      if (
        inserted.status !== 201 ||
        inserted.data?.length !== 1 ||
        inserted.data[0].owner_id !== actor.id
      )
        throw Error(`账号 ${label} 自有行写入失败（HTTP ${inserted.status}）。`)
      lines.push(`PASS：账号 ${label} 仅写入自己的行。`)
    }
    for (const [label, actor, other] of [
      ['A', a, b],
      ['B', b, a],
    ]) {
      const own = await api(filter(runId, actor.id), { token: actor.token })
      const foreign = await api(filter(runId, other.id), { token: actor.token })
      if (
        own.status !== 200 ||
        own.data?.length !== 1 ||
        own.data[0].owner_id !== actor.id ||
        foreign.status !== 200 ||
        foreign.data?.length !== 0
      )
        throw Error(
          `账号 ${label} RLS 读取隔离失败（自有 HTTP ${own.status}，跨账号 HTTP ${foreign.status}）。`,
        )
      lines.push(`PASS：账号 ${label} 读取自有行 1 条、跨账号 0 条。`)
      for (const method of ['PATCH', 'DELETE']) {
        const response = await api(filter(runId, other.id), {
          token: actor.token,
          method,
          prefer: 'return=representation',
          ...(method === 'PATCH' ? { body: { note: 'cross-account-write' } } : {}),
        })
        if (![200, 204].includes(response.status) || (response.data?.length ?? 0) !== 0)
          throw Error(`账号 ${label} 跨账号 ${method} 未被限制到 0 行（HTTP ${response.status}）。`)
      }
      lines.push(`PASS：账号 ${label} 跨账号更新和删除均影响 0 行。`)
      const forged = await api('foodday_p0_cloud_probe', {
        token: actor.token,
        method: 'POST',
        prefer: 'return=representation',
        body: { run_id: runId, owner_id: other.id, note: 'forged-owner' },
      })
      if (![401, 403].includes(forged.status))
        throw Error(`伪造归属写入未拒绝（HTTP ${forged.status}）。`)
      lines.push(`PASS：账号 ${label} 伪造他人归属被拒绝（HTTP ${forged.status}）。`)
    }
    const anonymous = await api(filter(runId, a.id))
    if (![401, 403].includes(anonymous.status))
      throw Error(`匿名读请求未被拒绝（HTTP ${anonymous.status}）。`)
    lines.push(`PASS：匿名读取被拒绝（HTTP ${anonymous.status}）。`)
    const anonymousInsert = await api('foodday_p0_cloud_probe', {
      method: 'POST',
      body: { run_id: runId, note: 'anonymous' },
    })
    if (![401, 403].includes(anonymousInsert.status))
      throw Error(`匿名写请求未被拒绝（HTTP ${anonymousInsert.status}）。`)
    lines.push(`PASS：匿名写入被拒绝（HTTP ${anonymousInsert.status}）。`)

    const rollback = await fetch(`${config.url}/rest/v1/rpc/foodday_p0_force_rollback`, {
      method: 'POST',
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${a.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_run_id: runId }),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    })
    const rollbackBody = await rollback.json().catch(() => null)
    if (rollback.status !== 400 || rollbackBody?.message !== 'foodday_p0_expected_rollback')
      throw Error(`回滚探针未命中预期异常（HTTP ${rollback.status}）。`)
    const afterRollback = await api(
      `foodday_p0_cloud_probe?run_id=eq.${runId}&owner_id=eq.${a.id}`,
      { token: a.token },
    )
    if (
      afterRollback.status !== 200 ||
      afterRollback.data?.length !== 1 ||
      afterRollback.data[0].note !== 'owner-A'
    )
      throw Error('事务回滚后原测试行没有恢复到之前的值。')
    lines.push(`PASS：事务探针返回错误（HTTP ${rollback.status}），检查确认更新已回滚。`)
  } catch (error) {
    lines.push(
      `FAIL/BLOCKED：${error.message || '网络或请求错误'}${runId ? `\n本次运行 ID：${runId}` : ''}`,
    )
    lines.push('失败时账号令牌仍只在当前页面内存中；关闭页面会清除。检查数据库前不要重复运行。')
  } finally {
    if (runId) {
      for (const [label, actor] of [
        ['A', a],
        ['B', b],
      ]) {
        if (!actor) continue
        const deleted = await api(filter(runId, actor.id), {
          token: actor.token,
          method: 'DELETE',
          prefer: 'return=representation',
        }).catch(() => null)
        const remaining =
          deleted && [200, 204].includes(deleted.status)
            ? await api(filter(runId, actor.id), { token: actor.token }).catch(() => null)
            : null
        if (
          deleted &&
          [200, 204].includes(deleted.status) &&
          (deleted.data?.length ?? 0) <= 1 &&
          remaining?.status === 200 &&
          remaining.data?.length === 0
        )
          lines.push(`PASS：账号 ${label} 本次临时行已清理并复核为 0 行。`)
        else lines.push(`BLOCKED：账号 ${label} 临时行清理未能确认。运行 ID：${runId}`)
      }
    }
    for (const actor of [a, b]) {
      if (!actor) continue
      await fetch(`${config.url}/auth/v1/logout?scope=local`, {
        method: 'POST',
        headers: { apikey: config.key, Authorization: `Bearer ${actor.token}` },
        cache: 'no-store',
        credentials: 'omit',
        signal: AbortSignal.timeout(5000),
      }).catch(() => {})
    }
    for (const field of fields) field.value = ''
    button.disabled = false
    report(lines)
  }
}
