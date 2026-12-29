import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'
import { publicConfig } from './src/services/config'
const cfg = publicConfig(
  process.env.FD_PUBLIC_URL || '',
  process.env.FD_PUBLIC_KEY || '',
  process.env.FD_SITE_ORIGIN || '',
)
if (process.env.FD_RELEASE === '1' && !cfg) throw Error('Missing approved public configuration')
export default defineConfig({
  base: '/FoodDay/',
  envDir: false,
  publicDir: false,
  cacheDir: 'scratch/vite',
  build: { assetsInlineLimit: 0, sourcemap: false },
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(cfg?.url ?? ''),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(cfg?.key ?? ''),
    'import.meta.env.VITE_SITE_ORIGIN': JSON.stringify(cfg?.origin ?? ''),
  },
  plugins: [
    uni(),
    {
      name: 'foodday-connection-policy',
      transformIndexHtml(html: string) {
        if (!html.includes("connect-src 'none'")) throw Error('Missing connection policy')
        return cfg ? html.replace("connect-src 'none'", `connect-src ${cfg.url}`) : html
      },
    },
  ],
})
