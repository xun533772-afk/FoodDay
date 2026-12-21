import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL || ''
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || ''
export const backendReady = /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) && /^sb_publishable_[\w-]+$/.test(key)

function platformStorage() {
  return {
    getItem: async (name: string) => {
      try { return uni.getStorageSync(name) || null } catch { return null }
    },
    setItem: async (name: string, value: string) => { uni.setStorageSync(name, value) },
    removeItem: async (name: string) => { uni.removeStorageSync(name) },
  }
}

export const supabase = backendReady ? createClient(url, key, {
  auth: {
    flowType: 'pkce',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: platformStorage(),
  },
}) : null

export function emailCallback() {
  // The current Supabase allowlist includes the localhost:3000 validation origin.
  // GitHub Pages builds clear public Supabase config and cannot use auth.
  return typeof window === 'undefined' ? undefined : `${window.location.origin}/`
}


