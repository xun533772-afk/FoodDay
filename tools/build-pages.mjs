import { spawnSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'

const pagesFile = 'src/pages.json'
const original = await readFile(pagesFile, 'utf8')
const previewPages = JSON.stringify({ pages: [{ path: 'pages/Preview', style: { navigationStyle: 'custom' } }], globalStyle: { backgroundColor: '#F8F5EE', navigationBarTitleText: '饭饭日记' } }, null, 2)
let exitCode = 0

await writeFile(pagesFile, previewPages)
try {
  const env = { ...process.env, FOODDAY_GITHUB_PAGES: '1' }
  const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
  const built = spawnSync(pnpm, ['exec', 'uni', 'build', '-p', 'h5'], { env, stdio: 'inherit', shell: process.platform === 'win32' })
  if (built.status !== 0) throw new Error(`uni H5 build failed with exit code ${built.status ?? 'unknown'}`)
  const pwa = spawnSync(process.execPath, ['tools/pwa.mjs'], { env, stdio: 'inherit' })
  if (pwa.status !== 0) throw new Error(`PWA generation failed with exit code ${pwa.status ?? 'unknown'}`)
  await writeFile('dist/build/h5/.nojekyll', '')
  console.log('GitHub Pages safe demo built at /FoodDay/ without the V0.1.0 account page.')
} catch (error) {
  exitCode = 1
  console.error(error instanceof Error ? error.message : error)
} finally {
  await writeFile(pagesFile, original)
}

process.exitCode = exitCode
