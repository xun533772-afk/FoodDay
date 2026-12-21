import { spawnSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'

const env = { ...process.env, FOODDAY_GITHUB_PAGES: '1' }
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
const built = spawnSync(pnpm, ['exec', 'uni', 'build', '-p', 'h5'], {
  env,
  stdio: 'inherit',
  shell: process.platform === 'win32',
})
if (built.status !== 0) {
  throw new Error(`uni H5 Pages build failed with exit code ${built.status ?? 'unknown'}`)
}
const pwa = spawnSync(process.execPath, ['tools/pwa.mjs'], { env, stdio: 'inherit' })
if (pwa.status !== 0) {
  throw new Error(`PWA generation failed with exit code ${pwa.status ?? 'unknown'}`)
}
await writeFile('dist/build/h5/.nojekyll', '')
console.log('GitHub Pages V0.1.0 guest demo built at /FoodDay/.')
