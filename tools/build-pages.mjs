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
const outputRoot = 'dist/build/h5'
const forbiddenNames = ['本地支持资料', '迭代版本', '.env.local', 'node_modules', 'test-results']
const { readdir } = await import('node:fs/promises')
const outputEntries = await readdir(outputRoot, { recursive: true })
const forbiddenOutput = outputEntries.filter((entry) => forbiddenNames.some((name) => entry.includes(name)))
if (forbiddenOutput.length > 0) {
  throw new Error(`Pages output contains private or local-only paths: ${forbiddenOutput.join(', ')}`)
}
await writeFile(`${outputRoot}/.nojekyll`, '')
console.log('GitHub Pages V0.1.0 guest demo built at /FoodDay/.')

