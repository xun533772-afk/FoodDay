import { createInterface } from 'node:readline'
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const env = parseEnv(readFileSync('.env.local', 'utf8'))
const url = env.VITE_SUPABASE_URL
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) throw new Error('本机 .env.local 缺少 Supabase 公开配置')

function readLine(prompt) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    rl.question(prompt, (value) => { rl.close(); resolve(value.trim()) })
  })
}

function readSecret(prompt) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY || !process.stdin.setRawMode) return reject(new Error('请在可交互 PowerShell 终端运行此脚本'))
    process.stdout.write(prompt)
    let value = ''
    const onData = (chunk) => {
      const char = chunk.toString()
      if (char === '\r' || char === '\n') {
        process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.removeListener('data', onData); process.stdout.write('\n'); resolve(value)
      } else if (char === '\u0003') {
        process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.removeListener('data', onData); reject(new Error('已取消'))
      } else if (char === '\u007f') value = value.slice(0, -1)
      else value += char
    }
    process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.on('data', onData)
  })
}

const emailA = await readLine('账号 A 邮箱（仅用于本次登录）：')
const passwordA = await readSecret('账号 A 密码（隐藏输入）：')
const emailB = await readLine('账号 B 邮箱（仅用于本次登录）：')
const passwordB = await readSecret('账号 B 密码（隐藏输入）：')
const makeClient = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const clientA = makeClient(); const clientB = makeClient()
const results = []
const record = (name, pass, detail = '') => results.push({ name, pass, detail })
const stop = (name, detail) => { record(name, false, detail); throw new Error(detail) }

const login = async (client, email, password, label) => {
  const result = await client.auth.signInWithPassword({ email, password })
  if (result.error || !result.data.user) stop(`${label}登录`, '登录失败，请确认使用专用测试账号和最新密码')
  record(`${label}普通 authenticated 登录`, true)
  return result.data.user.id
}
const idA = await login(clientA, emailA, passwordA, '账号 A')
const idB = await login(clientB, emailB, passwordB, '账号 B')

const readRow = async (client, ownerId, label) => {
  const result = await client.from('user_settings').select('*').eq('owner_id', ownerId).maybeSingle()
  if (result.error || !result.data) stop(label, result.error?.code || '没有读取到记录')
  return result.data
}
const beforeA = await readRow(clientA, idA, '读取账号 A 本人偏好')
const beforeB = await readRow(clientB, idB, '读取账号 B 本人偏好')
record('读取账号 A 本人偏好', true)
record('读取账号 B 本人偏好', true)

const crossRead = await clientA.from('user_settings').select('owner_id,version,default_people').eq('owner_id', idB)
record('账号 A 伪造账号 B owner_id 读取', !crossRead.error && Array.isArray(crossRead.data) && crossRead.data.length === 0, crossRead.error?.code || '')

const forgedOwner = randomUUID()
const crossInsert = await clientA.from('user_settings').insert({
  owner_id: forgedOwner,
  default_people: 2,
  appetite: 100,
  takeaway_per_person: 20,
  utility_enabled: false,
  utility_amount: null,
  auto_stock: false,
  stock_first: false,
}).select('owner_id').maybeSingle()
record('账号 A 伪造 owner_id 插入', Boolean(crossInsert.error) && !crossInsert.data, crossInsert.error?.code || '')

const attemptedPeopleB = Number(beforeB.default_people) === 4 ? 5 : 4
const crossUpdate = await clientA.from('user_settings').update({ default_people: attemptedPeopleB }).eq('owner_id', idB).select('owner_id,default_people').maybeSingle()
record('账号 A 伪造账号 B owner_id 更新', !crossUpdate.error && !crossUpdate.data, crossUpdate.error?.code || '')
const afterCross = await readRow(clientB, idB, '核对账号 B 越权更新后数据')
record('账号 B 数据未被越权修改', Number(afterCross.default_people) === Number(beforeB.default_people), 'B 的 default_people 保持不变')

const forgedSelf = await clientA.from('user_settings').update({ owner_id: idB }).eq('owner_id', idA).select('owner_id').maybeSingle()
record('普通用户直接修改 owner_id', Boolean(forgedSelf.error) && !forgedSelf.data, forgedSelf.error?.code || '')

await new Promise((resolve) => setTimeout(resolve, 1100))
const changedPeople = Number(beforeA.default_people) === 4 ? 5 : 4
const successful = await clientA.from('user_settings').update({ default_people: changedPeople }).eq('owner_id', idA).eq('version', beforeA.version).select('version,updated_at,default_people').maybeSingle()
if (successful.error || !successful.data) stop('成功更新账号 A 偏好', successful.error?.code || '没有返回更新行')
const successVersion = Number(successful.data.version)
const successTime = new Date(successful.data.updated_at).getTime()
const beforeTime = new Date(beforeA.updated_at).getTime()
record('version 自动递增', successVersion === Number(beforeA.version) + 1, `before=${beforeA.version},after=${successful.data.version}`)
record('updated_at 自动更新', Number.isFinite(successTime) && successTime > beforeTime, '成功更新后的时间晚于更新前')

const stale = await clientA.from('user_settings').update({ default_people: Number(successful.data.default_people) === 4 ? 5 : 4 }).eq('owner_id', idA).eq('version', beforeA.version).select('version,updated_at,default_people').maybeSingle()
record('旧 version 并发更新被拒绝', !stale.error && !stale.data, stale.error?.code || '')
const afterConflict = await readRow(clientA, idA, '读取冲突后账号 A 状态')
record('失败更新不修改 version', Number(afterConflict.version) === successVersion, `current=${afterConflict.version}`)
record('失败更新不修改 updated_at', afterConflict.updated_at === successful.data.updated_at, '冲突后时间戳保持不变')
record('失败更新不修改偏好', Number(afterConflict.default_people) === Number(successful.data.default_people), '冲突后人数保持不变')

const restored = await clientA.from('user_settings').update({ default_people: beforeA.default_people }).eq('owner_id', idA).eq('version', successVersion).select('version').maybeSingle()
record('恢复账号 A 测试前偏好值', !restored.error && Boolean(restored.data), restored.error?.code || '')
await clientA.auth.signOut(); await clientB.auth.signOut()

console.log('\nFoodDay V0.1.0 双账号 authenticated 联调结果')
for (const result of results) console.log(`${result.pass ? 'PASS' : 'FAIL'}  ${result.name}${result.detail ? `  (${result.detail})` : ''}`)
const failed = results.filter((result) => !result.pass)
console.log(`\n汇总：${results.length - failed.length}/${results.length} PASS`)
if (failed.length) process.exitCode = 1
