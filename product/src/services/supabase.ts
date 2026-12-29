import { requireWriter, writable } from './writer.ts'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { publicConfig, verifiedReader } from './config.ts'
const cfg = publicConfig(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  import.meta.env.VITE_SITE_ORIGIN,
)
export const backendReady = !!cfg
export const pagesDemo = !cfg
export let supabase: SupabaseClient | null = null
export function startAuth() {
  requireWriter()
  if (!cfg || supabase) return
  if (window.location.origin !== cfg.origin || !window.location.pathname.startsWith('/FoodDay/'))
    throw Error('site')
  supabase = createClient(cfg.url, cfg.key, {
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: `foodday-full-v020-${new URL(cfg.url).hostname}`,
      storage: {
        getItem: (name: string) => {
          requireWriter()
          const v = uni.getStorageSync(name)
          return v === '' || v == null ? null : v
        },
        setItem: (name: string, value: string) => {
          requireWriter()
          uni.setStorageSync(name, value)
          if (uni.getStorageSync(name) !== value) throw Error('storage')
        },
        removeItem: (name: string) => {
          requireWriter()
          uni.removeStorageSync(name)
          if (uni.getStorageSync(name)) throw Error('storage')
        },
      },
    },
  })
}
export function emailCallback() {
  if (!cfg || window.location.origin !== cfg.origin) throw Error('origin')
  return `${cfg.origin}/FoodDay/`
}
export function scopedClient(owner: string, active: () => boolean) {
  const source = supabase
  if (!source || !cfg) throw Error('unavailable')
  return createClient(cfg.url, cfg.key, {
    accessToken: verifiedReader(
      owner,
      () => writable() && active(),
      () => source.auth.getSession(),
      async (token) => {
        const { data, error } = await source.auth.getUser(token)
        return error ? undefined : data.user?.id
      },
    ),
  })
}
