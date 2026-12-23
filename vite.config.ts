import { defineConfig, loadEnv, type Plugin } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'

// Count only modules exposed by Rollup. This does not audit prebundled or copied assets.
const bundleProbe: Plugin = {
  name: 'foodday-p0-bundle-probe',
  apply: 'build',
  generateBundle(_, bundle) {
    const ids = new Set<string>()
    for (const part of Object.values(bundle)) {
      if (part.type !== 'chunk') continue
      for (const id of Object.keys(part.modules)) ids.add(id.replaceAll('\\', '/'))
    }
    const hits = [...ids].filter((id) => id.includes('/@intlify/message-resolver/'))
    console.log(`[P0] Rollup modules=${ids.size}, @intlify/message-resolver=${hits.length}`)
  },
}

export default defineConfig(({ mode, isPreview }) => {
  if (isPreview) return {}
  const githubPages = process.env.FOODDAY_GITHUB_PAGES === '1'
  const fixture = !githubPages && process.env.FOODDAY_FIXTURE === '1'
  const env = githubPages || fixture ? {} : loadEnv(mode, process.cwd(), 'VITE_')
  const url = env.VITE_SUPABASE_URL
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (
    (url || key) &&
    (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) || !/^sb_publishable_[\w-]+$/.test(key))
  ) {
    throw Error('Expected a Supabase project URL and publishable key only')
  }
  return {
    base: githubPages ? '/FoodDay/' : '/',
    define:
      githubPages || fixture
        ? {
            'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(''),
            'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(''),
            'import.meta.env.VITE_FOODDAY_PAGES_DEMO': JSON.stringify(githubPages ? '1' : '0'),
            'import.meta.env.VITE_FOODDAY_FIXTURE': JSON.stringify(fixture ? '1' : '0'),
          }
        : { 'import.meta.env.VITE_FOODDAY_FIXTURE': JSON.stringify('0') },
    plugins: [uni(), process.env.FOODDAY_BUNDLE_PROBE === '1' && bundleProbe],
  }
})
