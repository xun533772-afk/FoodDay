import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { Session } from '@supabase/supabase-js'
import { backendReady, emailCallback, pagesDemo, supabase } from './services/supabase'
import { defaults, dishes, merge, settings, yuan } from './kitchen'

const guestMenuKey = 'foodday:v010:guest-menu:v1'
const guestPrefsKey = 'foodday:v010:guest-settings:v1'
const recoveryIntentKey = 'foodday:v010:recovery-intent:v1'
const accountKey = (id: string, kind: 'menu' | 'prefs') => `foodday:v010:${kind}:${id}:v1`

export const useFooddayStore = defineStore('foodday', () => {
  const tab = ref('home'); const query = ref(''); const picked = ref<number[]>([]); const prefs = ref(defaults())
  const session = ref<Session | null>(null); const authMode = ref<'login' | 'signup' | 'recover'>('login')
  const authMessage = ref(pagesDemo ? '游客体验版暂不开放账号登录，当前数据只保存在本机' : backendReady ? '邮箱验证后即可登录' : '认证未配置；请检查本机 .env.local')
  const busy = ref(false); const ready = ref(false); const settingsMessage = ref('访客偏好只保存在本机；登录后可保存到账户')
  const authEmail = ref(''); const authPassword = ref(''); const recoveryPassword = ref(''); const recoveryPending = ref(false); const settingsConflict = ref(false)
  let settingsVersion: number | null = null
  const storage = { get<T>(key: string, fallback: T) { try { return uni.getStorageSync(key) || fallback } catch { return fallback } }, set(key: string, value: unknown) { try { uni.setStorageSync(key, value); return true } catch { return false } }, remove(key: string) { try { uni.removeStorageSync(key); return true } catch { return false } } }
  function keys() { return session.value ? { menu: accountKey(session.value.user.id, 'menu'), prefs: accountKey(session.value.user.id, 'prefs') } : { menu: guestMenuKey, prefs: guestPrefsKey } }
  function loadLocal() { const key = keys(); picked.value = storage.get<number[]>(key.menu, []); prefs.value = { ...defaults(), ...storage.get(key.prefs, {}) } }
  function saveLocal() { const key = keys(); return storage.set(key.menu, picked.value) && storage.set(key.prefs, prefs.value) }
  function hasAuthCallbackCode() { return typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('code') }
  async function initializeAuth() {
    if (!supabase) return
    const recoveryIntent = storage.get(recoveryIntentKey, false)
    const callbackCodePresent = hasAuthCallbackCode()
    const { data, error } = await supabase.auth.getSession()
    if (error) {
      if (callbackCodePresent || recoveryIntent) authMessage.value = '重置链接无法在当前浏览器建立会话，请在发起重置请求的同一浏览器打开邮件链接'
      return
    }
    session.value = data.session
    loadLocal()
    if (session.value) {
      if (recoveryIntent) recoveryPending.value = true
      void loadSettings()
    } else if (callbackCodePresent || recoveryIntent) {
      authMessage.value = '重置链接无法在当前浏览器建立会话，请在发起重置请求的同一浏览器打开邮件链接'
    }
  }
  function init() { if (ready.value) return; loadLocal(); if (supabase) { supabase.auth.onAuthStateChange((event, next) => { const previous = session.value?.user.id; session.value = next; if (event === 'PASSWORD_RECOVERY') recoveryPending.value = true; if (event === 'SIGNED_OUT') recoveryPending.value = false; if (next?.user.id !== previous) { loadLocal(); void loadSettings() } }); void initializeAuth() }; ready.value = true }
  const filteredDishes = () => { const needle = query.value.trim().toLocaleLowerCase(); return dishes.filter((dish) => !needle || dish.name.toLocaleLowerCase().includes(needle)) }
  function toggleDish(id: number) { picked.value = picked.value.includes(id) ? picked.value.filter((x) => x !== id) : merge(picked.value, [id]); if (!saveLocal()) settingsMessage.value = '本机存储失败，请保留当前菜单并重试' }
  function randomDish() { const choices = filteredDishes().filter((dish) => !picked.value.includes(dish.id)); if (choices.length) toggleDish(choices[Math.floor(Math.random() * choices.length)].id); else settingsMessage.value = '当前筛选结果都已加入菜单' }
  function setAuthMode(mode: typeof authMode.value) { authMode.value = mode; authMessage.value = pagesDemo ? '游客体验版暂不开放账号登录，当前数据只保存在本机' : mode === 'login' ? '邮箱验证后即可登录' : mode === 'signup' ? '请使用本人可访问的邮箱，完成邮件验证后再登录' : '输入邮箱申请密码重置链接' }
  async function authenticate() { if (busy.value) return; if (pagesDemo) { authMessage.value = '游客体验版暂不开放账号登录，当前数据只保存在本机'; return }; if (!supabase) { authMessage.value = '缺少有效的 Supabase 公开配置'; return }; busy.value = true; try { const email = authEmail.value.trim().toLowerCase(); if (!email) throw Error('请填写邮箱'); if (authMode.value !== 'recover' && authPassword.value.length < 8) throw Error('密码至少需要 8 个字符'); if (authMode.value === 'signup') { const { error } = await supabase.auth.signUp({ email, password: authPassword.value, options: { emailRedirectTo: emailCallback() } }); if (error) throw error; authMessage.value = '注册请求已提交，请查收验证邮件。' } else if (authMode.value === 'recover') { const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: emailCallback() }); if (error) throw error; storage.set(recoveryIntentKey, true); authMessage.value = '如邮箱已注册，Supabase 将发送重置邮件。' } else { const { error } = await supabase.auth.signInWithPassword({ email, password: authPassword.value }); if (error) throw error; authPassword.value = ''; authMessage.value = '登录成功；账户数据由 RLS 隔离。' } } catch (error) { authMessage.value = error instanceof Error ? error.message : '认证请求失败，请检查网络后重试' } finally { busy.value = false } }
  async function updatePassword() { if (!supabase || busy.value) return; if (recoveryPassword.value.length < 8) { authMessage.value = '新密码至少需要 8 个字符'; return }; busy.value = true; try { const { error } = await supabase.auth.updateUser({ password: recoveryPassword.value }); if (error) throw error; recoveryPassword.value = ''; recoveryPending.value = false; storage.remove(recoveryIntentKey); await supabase.auth.signOut(); setAuthMode('login'); authMessage.value = '密码已更新，请重新登录确认。' } catch (error) { authMessage.value = error instanceof Error ? error.message : '密码更新失败' } finally { busy.value = false } }
  async function signOut() { if (!supabase) return; const { error } = await supabase.auth.signOut(); if (error) authMessage.value = error.message; else { session.value = null; settingsVersion = null; recoveryPending.value = false; storage.remove(recoveryIntentKey); authPassword.value = ''; setAuthMode('login'); loadLocal(); settingsMessage.value = '已退出登录；游客菜单和偏好仍保存在本机' } }
  async function loadSettings() { if (!supabase || !session.value) return; const userId = session.value.user.id; try { const { data, error } = await supabase.from('user_settings').select('*').eq('owner_id', userId).maybeSingle(); if (session.value?.user.id !== userId) return; if (error) throw error; settingsVersion = data?.version ?? null; if (data) { prefs.value = { people: String(data.default_people), appetite: data.appetite, price: yuan(data.takeaway_per_person), utility: data.utility_enabled, amount: yuan(data.utility_amount), stock: data.auto_stock, first: data.stock_first }; storage.set(keys().prefs, prefs.value) }; settingsMessage.value = data ? '已从账户读取偏好' : '此账户尚无云端偏好；保存时会创建个人记录' } catch (error) { settingsMessage.value = error instanceof Error ? `${error instanceof Error ? error.message : '读取失败'}（请确认迁移已应用）` : '账户偏好读取失败' } }
  async function saveSettings() { try { const payload = settings(prefs.value); if (!session.value || !supabase) { if (!saveLocal()) throw Error('本机存储失败，请重试'); settingsMessage.value = '访客偏好已保存在本机；登录后可同步到账户'; return }; if (busy.value) return; busy.value = true; const userId = session.value.user.id; const result = settingsVersion == null ? await supabase.from('user_settings').insert(payload).select('version').maybeSingle() : await supabase.from('user_settings').update(payload).eq('owner_id', userId).eq('version', settingsVersion).select('version').maybeSingle(); if (result.error) throw result.error; if (!result.data) { settingsConflict.value = true; throw Error('偏好已在其他设备修改，请重新读取后再保存') }; settingsVersion = result.data.version; settingsConflict.value = false; storage.set(keys().prefs, prefs.value); settingsMessage.value = '偏好已安全保存到当前账户' } catch (error) { settingsMessage.value = error instanceof Error ? error.message : '偏好保存失败' } finally { busy.value = false } }
  const pickedDishes = () => dishes.filter((dish) => picked.value.includes(dish.id))
  return { tab, query, picked, prefs, session, pagesDemo, authMode, authMessage, busy, ready, settingsMessage, authEmail, authPassword, recoveryPassword, recoveryPending, settingsConflict, filteredDishes, pickedDishes, toggleDish, randomDish, setAuthMode, authenticate, updatePassword, signOut, saveSettings, loadSettings, init }
})
