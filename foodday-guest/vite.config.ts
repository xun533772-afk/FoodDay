import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'
export default defineConfig({
  base: '/foodday-v020-preview/',
  envDir: 'offline-config',
  publicDir: false,
  cacheDir: 'scratch/vite',
  build: { assetsInlineLimit: 0, sourcemap: false },
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(''),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(''),
    'import.meta.env.VITE_FOODDAY_PAGES_DEMO': JSON.stringify('1'),
    'import.meta.env.VITE_FOODDAY_FIXTURE': JSON.stringify('0'),
  },
  plugins: [uni()],
})
