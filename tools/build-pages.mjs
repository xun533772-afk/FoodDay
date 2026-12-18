import { spawnSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'

const env = { ...process.env, FOODDAY_GITHUB_PAGES: '1' }
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
const built = spawnSync(pnpm, ['exec', 'uni', 'build', '-p', 'h5'], {
  env,
  stdio: 'inherit',
  shell: process.platform === 'win32',
})
if (built.status !== 0) process.exit(built.status ?? 1)
const pwa = spawnSync(process.execPath, ['tools/pwa.mjs'], { env, stdio: 'inherit' })
if (pwa.status !== 0) process.exit(pwa.status ?? 1)
await writeFile('dist/build/h5/.nojekyll', '')
console.log('GitHub Pages safe demo built at /FoodDay/ with no Supabase credentials or email callback page.')

