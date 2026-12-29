import { requireWriter } from './services/writer.ts'
import { ref } from 'vue'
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
import { defaults, settings, yuan } from './kitchen.ts'
const guestPrefsKey = 'foodday:full:v010:guest-settings:v1'
const recoveryIntentKey = 'foodday:full:v010:recovery-intent:v1'

export const useFooddayStore = defineStore('foodday', () => {
  const tab = ref('home')
  const prefs = ref(defaults())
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
  const busy = ref(false)
  const ready = ref(false)
  const settingsMessage = ref('访客偏好只保存在本机；登录后可保存到账户')
  const authEmail = ref('')
  const authPassword = ref('')
  const recoveryPassword = ref('')
  const recoveryPending = ref(false)
  const settingsConflict = ref(false)
  let authEpoch = 0,
    settingsRead = 0
  let unsubscribe: (() => void) | undefined
  function dispose() {
    authEpoch++
    settingsRead++
    unsubscribe?.()
    unsubscribe = undefined
    ready.value = false
    authPassword.value = recoveryPassword.value = authEmail.value = ''
  }
  let settingsVersion: number | null = null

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
  }
  function saveLocal() {
    return storage.set(keys().prefs, prefs.value)
  }

  function hasAuthCallbackCode() {
    return typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('code')
  }

  let callbackRecovery = false
  async function initializeAuth() {
    if (!supabase) return
    const recoveryIntent = callbackRecovery
    const callbackCodePresent = hasAuthCallbackCode()
    const at = authEpoch
    const { data, error } = await supabase.auth.getSession()
    if (at !== authEpoch) return
    if (error) {
      if (callbackCodePresent || recoveryIntent)
        authMessage.value =
          '重置链接无法在当前浏览器建立会话，请在发起重置请求的同一浏览器打开邮件链接'
      return
    }
    if (recoveryIntent && data.session) {
      recoveryPending.value = true
      tab.value = 'mine'
    }
    if (data.session?.user.id !== session.value?.user.id) prefs.value = defaults()
    session.value = identity(data.session)
    loadLocal()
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
      const sub = supabase.auth.onAuthStateChange((event, next) => {
        const previous = session.value?.user.id
        const changed = next?.user.id !== previous
        if (changed) {
          prefs.value = defaults()
          authEpoch++
          settingsRead++
          settingsVersion = null
          settingsConflict.value = false
          settingsMessage.value =
            authMessage.value =
            authEmail.value =
            authPassword.value =
            recoveryPassword.value =
              ''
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
          if (next)
            setTimeout(() => {
              if (at === authEpoch && !recoveryPending.value) void loadSettings()
            }, 0)
        }
      })
      unsubscribe = () => sub.data.subscription.unsubscribe()
      void initializeAuth().catch(() => {
        authMessage.value = '无法恢复登录，请检查浏览器存储和网络'
      })
    }
    ready.value = true
  }

  function setAuthMode(mode: typeof authMode.value) {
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
    if (busy.value) return
    if (pagesDemo) {
      authMessage.value = '游客体验版暂不开放账号登录，当前数据只保存在本机'
      return
    }
    if (!supabase) {
      authMessage.value = '当前站点尚未开放登录'
      return
    }
    busy.value = true
    try {
      const email = authEmail.value.trim().toLowerCase()
      if (!email) throw Error('请填写邮箱')
      if (authMode.value !== 'recover' && authPassword.value.length < 8)
        throw Error('密码至少需要 8 个字符')
      if (authMode.value !== 'recover') storage.remove(recoveryIntentKey)
      if (authMode.value === 'signup') {
        const { error } = await supabase.auth.signUp({
          email,
          password: authPassword.value,
          options: { emailRedirectTo: emailCallback() },
        })
        if (error) throw error
        authMessage.value = '注册请求已提交，请查收验证邮件。'
      } else if (authMode.value === 'recover') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: emailCallback(),
        })
        if (error) throw error
        storage.set(recoveryIntentKey, true)
        authMessage.value = '如邮箱已注册，Supabase 将发送重置邮件。'
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password: authPassword.value,
        })
        if (error) throw error
        authPassword.value = ''
        authMessage.value = '已登录'
      }
    } catch {
      authMessage.value = '认证未完成，请核对邮箱、密码长度和网络后重试'
    } finally {
      busy.value = false
    }
  }
  async function updatePassword() {
    if (!supabase || busy.value || !recoveryPending.value) return
    if (recoveryPassword.value.length < 8) {
      authMessage.value = '新密码至少需要 8 个字符'
      return
    }
    busy.value = true
    try {
      const { error } = await supabase.auth.updateUser({ password: recoveryPassword.value })
      if (error) throw error
      recoveryPassword.value = ''
      await signOut()
      authMessage.value = session.value
        ? '密码已更新，请手动退出后重新登录'
        : '密码已更新，请重新登录确认。'
    } catch {
      authMessage.value = '密码更新未完成，请重试'
    } finally {
      busy.value = false
    }
  }
  async function signOut() {
    if (!supabase) return
    const before = session.value?.user.id
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      if (error) throw error
      if (session.value && session.value.user.id !== before) return
      prefs.value = defaults()
      session.value = null
      settingsVersion = null
      recoveryPending.value = false
      storage.remove(recoveryIntentKey)
      authPassword.value = recoveryPassword.value = authEmail.value = ''
      setAuthMode('login')
      loadLocal()
      settingsMessage.value = '已退出，原账号的离线记录保留在本机'
    } catch {
      settingsMessage.value = authMessage.value = '退出未确认。请勿交给他人，恢复网络后重试。'
    }
  }
  async function loadSettings() {
    if (!supabase || !session.value || recoveryPending.value) return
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
        storage.set(keys().prefs, prefs.value)
      }
      settingsMessage.value = data ? '已从账户读取偏好' : '此账户尚无云端偏好；保存时会创建个人记录'
    } catch {
      if (at === authEpoch && sequence === settingsRead) {
        settingsConflict.value = true
        settingsMessage.value = '账户偏好读取失败，请重新读取后再保存'
      }
    }
  }
  async function saveSettings() {
    if (busy.value || recoveryPending.value) return
    const at = authEpoch
    try {
      const payload = settings(prefs.value)
      if (!session.value || !supabase) {
        if (!saveLocal()) throw Error('本机存储失败，请重试')
        settingsMessage.value = '访客偏好已保存在本机；登录后可同步到账户'
        return
      }
      if (settingsConflict.value) return
      settingsRead++
      const submitted = JSON.parse(JSON.stringify(prefs.value))
      busy.value = true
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
      settingsMessage.value = !cached
        ? '云端已保存，本机缓存失败'
        : JSON.stringify(submitted) === JSON.stringify(prefs.value)
          ? '偏好已保存到当前账户'
          : '已保存提交时的偏好，当前编辑尚未提交'
    } catch {
      if (at === authEpoch)
        settingsMessage.value = settingsConflict.value
          ? '偏好已在其他设备修改，请重新读取后再保存'
          : '偏好保存失败，请检查输入和连接'
    } finally {
      busy.value = false
    }
  }

  return {
    dispose,
    tab,
    prefs,
    session,
    pagesDemo,
    authMode,
    authMessage,
    busy,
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
