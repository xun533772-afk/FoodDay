import { requireWriter } from './services/writer.ts'
import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { Session } from '@supabase/supabase-js'
import {
  backendReady,
  scopedClient,
  emailCallback,
  pagesDemo,
  supabase,
} from './services/supabase.ts'
import { savePreferences } from './services/preferences.ts'
import { defaults, preferenceErrors, settings, yuan } from './kitchen.ts'
const guestPrefsKey = 'foodday:full:v010:guest-settings:v1'
const recoveryIntentKey = 'foodday:full:v010:recovery-intent:v1'

// Only display known messages. Auth errors can include request or account details.
function authFailure(error: unknown) {
  const { code, name, status } = (error ?? {}) as { code?: string; name?: string; status?: number }
  if (code === 'email_not_confirmed') return '邮箱尚未确认，请先点击邮件中的验证链接，再登录。'
  if (code === 'invalid_credentials') return '邮箱或密码不正确，请核对后重试。'
  if (code === 'email_address_invalid') return '请检查邮箱地址的格式。'
  if (status === 429) return '请求过于频繁，请稍后再试。'
  if (name === 'TimeoutError' || code === 'request_timeout' || status === 408 || status === 504)
    return '请求超时，请检查网络后重试。'
  if (status === 401 || name === 'AuthSessionMissingError' ||
      ['session_expired', 'session_not_found', 'refresh_token_not_found', 'bad_jwt'].includes(code ?? ''))
    return '登录已失效，请重新登录。'
  if (name === 'AuthRetryableFetchError' || name === 'TypeError' || status === 0 || (status && status >= 500))
    return '暂时无法连接，请检查网络后重试。'
  return '认证未完成，请检查输入后重试。'
}

export const useFooddayStore = defineStore('foodday', () => {
  const tab = ref('home')
  const prefs = ref(defaults())
  const savedPreferences = ref(JSON.stringify(prefs.value))
  const preferencesSaved = computed(() => savedPreferences.value === JSON.stringify(prefs.value))
  const restoringSession = ref(false)
  const fieldErrors = computed(() => preferenceErrors(prefs.value))
  const readingSettings = ref(false)
  function identity(current: Session | null) {
    return current ? { user: { id: current.user.id, email: current.user.email } } : null
  }
  const session = ref<ReturnType<typeof identity>>(null)
  const authMode = ref<'login' | 'signup' | 'recover'>('login')
  const authMessage = ref(
    pagesDemo
      ? '游客体验版暂不开放账号登录，当前数据只保存在本机'
      : backendReady
        ? '邮箱验证后即可登录'
        : '当前站点尚未开放登录',
  )
  const operation = ref<'auth' | 'password' | 'updated' | 'exit' | 'save' | null>(null)
  const busy = computed(() => operation.value !== null)
  const ready = ref(false)
  const loginRequired = ref(false)
  const settingsMessage = ref('访客偏好只保存在本机；登录后可保存到账户')
  const authEmail = ref('')
  const authPassword = ref('')
  const recoveryPassword = ref('')
  const recoveryPending = ref(false)
  const settingsConflict = ref(false)
  let authEpoch = 0,
    settingsRead = 0
  let unsubscribe: (() => void) | undefined
  let settingsVersion: number | null = null
  function resetIdentity() {
    authEpoch++
    settingsRead++
    operation.value = null
    loginRequired.value = false
    settingsVersion = null
    readingSettings.value = false
    settingsConflict.value = false
    recoveryPending.value = false
    authMode.value = 'login'
    authPassword.value = recoveryPassword.value = authEmail.value = ''
    authMessage.value = settingsMessage.value = ''
    prefs.value = defaults()
  }
  function dispose() {
    unsubscribe?.()
    unsubscribe = undefined
    resetIdentity()
    session.value = null
    ready.value = false
  }
  const storage = {
    get<T>(key: string, fallback: T) {
      try {
        return uni.getStorageSync(key) || fallback
      } catch {
        return fallback
      }
    },
    set(key: string, value: unknown) {
      try {
        requireWriter()
        uni.setStorageSync(key, value)
        return true
      } catch {
        return false
      }
    },
    remove(key: string) {
      try {
        requireWriter()
        uni.removeStorageSync(key)
        return true
      } catch {
        return false
      }
    },
  }

  function keys() {
    return {
      prefs: session.value ? `foodday:full:v010:prefs:${session.value.user.id}:v1` : guestPrefsKey,
    }
  }
  function loadLocal() {
    const key = keys().prefs
    prefs.value = defaults()
    try {
      const raw = storage.get(key, storage.get(key.replace('foodday:full:', 'foodday:'), {}))
      const next = { ...defaults(), ...raw }
      settings(next)
      prefs.value = next
    } catch {
      settingsMessage.value = '旧偏好无法读取，已保留原记录'
    }
    savedPreferences.value = JSON.stringify(prefs.value)
  }
  function saveLocal() {
    const saved = storage.set(keys().prefs, prefs.value)
    if (saved) savedPreferences.value = JSON.stringify(prefs.value)
    return saved
  }

  function hasAuthCallbackCode() {
    return typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('code')
  }

  let callbackRecovery = false
  function returnToGuest(message: string) {
    resetIdentity()
    session.value = null
    callbackRecovery = false
    storage.remove(recoveryIntentKey)
    settingsMessage.value = '游客偏好只保存在本机。原账号的离线记录已保留。'
    loadLocal()
    authMessage.value = message
  }
  async function initializeAuth() {
    if (!supabase) return
    const recoveryIntent = callbackRecovery
    const callbackCodePresent = hasAuthCallbackCode()
    const at = authEpoch
    const { data, error } = await supabase.auth.getSession().catch((error: unknown) => ({
      data: { session: null }, error,
    }))
    if (at !== authEpoch) return
    if (error) {
      if (callbackCodePresent || recoveryIntent)
        authMessage.value =
          '重置链接无法在当前浏览器建立会话，请在发起重置请求的同一浏览器打开邮件链接'
      else authMessage.value = authFailure(error)
      return
    }
    const changed = data.session?.user.id !== session.value?.user.id
    if (changed) resetIdentity()
    if (recoveryIntent && data.session) {
      recoveryPending.value = true
      tab.value = 'mine'
    }
    session.value = identity(data.session)
    if (changed) loadLocal()
    if (session.value) {
      if (!recoveryPending.value) void loadSettings()
    } else if (callbackCodePresent || recoveryIntent) {
      authMessage.value =
        '重置链接无法在当前浏览器建立会话，请在发起重置请求的同一浏览器打开邮件链接'
    }
  }

  function init() {
    if (ready.value) return
    loadLocal()
    if (supabase) {
      callbackRecovery = hasAuthCallbackCode() && storage.get(recoveryIntentKey, false)
      let active = true
      const sub = supabase.auth.onAuthStateChange((event, next) => {
        if (!active) return
        const previous = session.value?.user.id
        const changed = next?.user.id !== previous
        if (event === 'SIGNED_OUT' && previous) {
          const expired = operation.value !== 'exit' && operation.value !== 'updated'
          const message = operation.value === 'exit'
            ? '已退出登录，已切换到游客模式。'
            : operation.value === 'updated' ? '密码已更新，请重新登录。' : '登录已失效，请重新登录。'
          returnToGuest(message)
          loginRequired.value = expired
          return
        }
        if (changed) {
          resetIdentity()
          if (previous) callbackRecovery = false
        }
        if (event === 'PASSWORD_RECOVERY' || (next && callbackRecovery)) {
          recoveryPending.value = true
          tab.value = 'mine'
        }
        session.value = identity(next)
        if (event === 'SIGNED_OUT') {
          callbackRecovery = false
          recoveryPending.value = false
          storage.remove(recoveryIntentKey)
        }
        if (changed) {
          loadLocal()
          const at = authEpoch
          if (next && !recoveryPending.value) {
            readingSettings.value = true
            setTimeout(() => {
              if (at === authEpoch && !recoveryPending.value) void loadSettings()
            }, 0)
          }
        }
      })
      unsubscribe = () => {
        active = false
        sub.data.subscription.unsubscribe()
      }
      restoringSession.value = true
      void initializeAuth().finally(() => {
        if (active) restoringSession.value = false
      })
    }
    ready.value = true
  }

  function setAuthMode(mode: typeof authMode.value) {
    if (busy.value) return
    authMode.value = mode
    authMessage.value = pagesDemo
      ? '游客体验版暂不开放账号登录，当前数据只保存在本机'
      : mode === 'login'
        ? '邮箱验证后即可登录'
        : mode === 'signup'
          ? '请使用本人可访问的邮箱，完成邮件验证后再登录'
          : '输入邮箱申请密码重置链接'
  }
  async function authenticate() {
    if (busy.value || session.value) return
    if (pagesDemo) {
      authMessage.value = '游客体验版暂不开放账号登录，当前数据只保存在本机'
      return
    }
    if (!supabase) {
      authMessage.value = '当前站点尚未开放登录'
      return
    }
    const email = authEmail.value.trim().toLowerCase()
    if (!/^[^@\s]+@[^@\s]+$/.test(email)) {
      authMessage.value = '请填写有效的邮箱地址。'
      return
    }
    if (authMode.value !== 'recover' && authPassword.value.length < 8) {
      authMessage.value = '密码至少需要 8 个字符。'
      return
    }
    const at = authEpoch
    operation.value = 'auth'
    authMessage.value = ''
    loginRequired.value = false
    try {
      if (authMode.value !== 'recover') storage.remove(recoveryIntentKey)
      if (authMode.value === 'signup') {
        const { error } = await supabase.auth.signUp({
          email,
          password: authPassword.value,
          options: { emailRedirectTo: emailCallback() },
        })
        if (at !== authEpoch) return
        if (error) throw error
        authMessage.value = '注册请求已提交，请查收验证邮件。'
      } else if (authMode.value === 'recover') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: emailCallback(),
        })
        if (at !== authEpoch) return
        if (error) throw error
        storage.set(recoveryIntentKey, true)
        authMessage.value = '如邮箱已注册，Supabase 将发送重置邮件。'
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password: authPassword.value,
        })
        if (at !== authEpoch) return
        if (error) throw error
        authPassword.value = ''
        authMessage.value = '已登录'
      }
    } catch (error) {
      if (at === authEpoch) authMessage.value = authFailure(error)
    } finally {
      if (at === authEpoch) operation.value = null
    }
  }
  async function updatePassword() {
    if (!supabase || busy.value || !recoveryPending.value) return
    if (recoveryPassword.value.length < 8) {
      authMessage.value = '新密码至少需要 8 个字符'
      return
    }
    const at = authEpoch
    operation.value = 'password'
    try {
      const { error } = await supabase.auth.updateUser({ password: recoveryPassword.value })
      if (at !== authEpoch) return
      if (error) throw error
      recoveryPassword.value = ''
      operation.value = 'updated'
      await finishExit(at, true)
    } catch {
      if (at === authEpoch) authMessage.value = '密码更新未完成，请重试'
    } finally {
      if (at === authEpoch) operation.value = null
    }
  }
  async function signOut() {
    if (!supabase || busy.value || !session.value) return
    operation.value = 'exit'
    await finishExit(authEpoch, false)
  }
  async function finishExit(at: number, updated: boolean) {
    if (!supabase) return
    authMessage.value = '正在退出登录…'
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      // SIGNED_OUT may already have restored the guest workspace.
      if (at !== authEpoch) return
      if (error) throw error
      returnToGuest(updated ? '密码已更新，请重新登录。' : '已退出登录，已切换到游客模式。')
    } catch {
      if (at === authEpoch)
        authMessage.value = `${updated ? '密码已更新，' : ''}退出未确认。请勿交给他人，恢复网络后重试。`
    } finally {
      if (at === authEpoch) operation.value = null
    }
  }
  async function loadSettings() {
    if (!supabase || !session.value || recoveryPending.value || operation.value === 'save') return
    readingSettings.value = true
    settingsMessage.value = '正在读取账户偏好…'
    const userId = session.value.user.id,
      at = authEpoch,
      sequence = ++settingsRead
    const original = JSON.stringify(prefs.value)
    try {
      const { data, error } = await scopedClient(
        userId,
        () => session.value?.user.id === userId && at === authEpoch && !recoveryPending.value,
      )
        .from('user_settings')
        .select('*')
        .eq('owner_id', userId)
        .maybeSingle()
      if (
        session.value?.user.id !== userId ||
        at !== authEpoch ||
        sequence !== settingsRead ||
        recoveryPending.value
      )
        return
      if (original !== JSON.stringify(prefs.value)) {
        settingsConflict.value = true
        settingsMessage.value = '正在编辑偏好，请核对后重新读取'
        return
      }
      if (error) throw error
      settingsVersion = data?.version ?? null
      settingsConflict.value = false
      if (data) {
        prefs.value = {
          people: String(data.default_people),
          appetite: data.appetite,
          price: yuan(data.takeaway_per_person),
          utility: data.utility_enabled,
          amount: yuan(data.utility_amount),
          stock: data.auto_stock,
          first: data.stock_first,
        }
        savedPreferences.value = JSON.stringify(prefs.value)
        if (!storage.set(keys().prefs, prefs.value)) {
          settingsMessage.value = '已读取账户偏好，本机缓存失败。请检查存储空间。'
          return
        }
      }
      settingsMessage.value = data ? '已从账户读取偏好' : '此账户尚无云端偏好；保存时会创建个人记录'
    } catch (error) {
      if (at === authEpoch && sequence === settingsRead) {
        settingsConflict.value = true
        settingsMessage.value = error instanceof Error && error.message === 'session'
          ? '无法确认当前账号，请重新登录。'
          : '账户偏好读取失败，请检查网络并重新读取后再保存。'
      }
    } finally {
      if (at === authEpoch && sequence === settingsRead) readingSettings.value = false
    }
  }
  async function saveSettings() {
    if (busy.value || readingSettings.value || recoveryPending.value || settingsConflict.value) return
    if (Object.keys(fieldErrors.value).length) {
      settingsMessage.value = fieldErrors.value.amount ?? '请检查标出的输入项。'
      return
    }
    const at = authEpoch
    try {
      const payload = settings(prefs.value)
      if (!session.value || !supabase) {
        settingsMessage.value = saveLocal()
          ? '游客偏好已保存在本机。'
          : '本机保存失败，请检查存储空间后重试。'
        return
      }
      settingsRead++
      const submitted = JSON.parse(JSON.stringify(prefs.value))
      operation.value = 'save'
      settingsMessage.value = '正在保存偏好…'
      const userId = session.value.user.id
      const scoped = scopedClient(
        userId,
        () => session.value?.user.id === userId && at === authEpoch && !recoveryPending.value,
      )
      const result = await savePreferences(scoped, userId, settingsVersion, payload)
      if (session.value?.user.id !== userId || at !== authEpoch || recoveryPending.value) return
      if (result.error) {
        settingsConflict.value = result.error.code === '23505'
        throw result.error
      }
      if (!result.data) {
        settingsConflict.value = true
        throw Error('偏好已在其他设备修改，请重新读取后再保存')
      }
      settingsVersion = result.data.version
      settingsConflict.value = false
      const cached = storage.set(keys().prefs, submitted)
      savedPreferences.value = JSON.stringify(submitted)
      settingsMessage.value = !cached
        ? '云端已保存，本机缓存失败'
        : JSON.stringify(submitted) === JSON.stringify(prefs.value)
          ? '偏好已保存到当前账户'
          : '已保存提交时的偏好，当前编辑尚未提交'
    } catch (error) {
      if (at === authEpoch)
        settingsMessage.value = settingsConflict.value
          ? '偏好已在其他设备修改，请重新读取后再保存'
          : error instanceof Error && error.message === 'session'
            ? '无法确认当前账号，请重新登录。'
            : '偏好保存未确认，输入已保留，请检查网络后重试。'
    } finally {
      if (at === authEpoch) operation.value = null
    }
  }

  return {
    dispose,
    tab,
    prefs,
    preferencesSaved,
    restoringSession,
    preferenceErrors: fieldErrors,
    readingSettings,
    session,
    pagesDemo,
    authMode,
    authMessage,
    busy,
    operation,
    loginRequired,
    ready,
    settingsMessage,
    authEmail,
    authPassword,
    recoveryPassword,
    recoveryPending,
    settingsConflict,
    setAuthMode,
    authenticate,
    updatePassword,
    signOut,
    saveSettings,
    loadSettings,
    init,
  }
})
