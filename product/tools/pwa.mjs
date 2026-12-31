import { relative,resolve } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { crc32, deflateSync } from 'node:zlib'

// Original rice-bowl test icon. No external assets or image encoder dependency.
function icon(n) {
  const word = (number) => {
    const b = Buffer.alloc(4)
    b.writeUInt32BE(number)
    return b
  }
  const chunk = (name, data) => {
    const bytes = Buffer.concat([Buffer.from(name), data])
    return Buffer.concat([word(data.length), bytes, word(crc32(bytes))])
  }
  const raw = Buffer.alloc(n * (3 * n + 1))
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = j / n - 0.5,
        y = i / n - 0.5
      const bowl = y >= 0 && x * x + y * y < 0.08
      const rice = y < -0.035 && x * x + 2 * y * y < 0.065
      const yolk = (x - 0.06) ** 2 + (y + 0.105) ** 2 < 0.003
      raw.writeUIntBE(
        yolk ? 0xe5b17d : bowl || rice ? 0xfff9ed : 0x365843,
        i * (3 * n + 1) + 1 + j * 3,
        3,
      )
    }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([word(n), word(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
const out = 'dist/release/'
const base = '/FoodDay/'
const build = randomUUID()
if (resolve(process.cwd()) !== resolve((await import('node:url')).fileURLToPath(new URL('../',import.meta.url)))) throw Error('Unexpected working directory')
const html = await readFile(`${out}index.html`,'utf8')
if (!html.includes(`${base}assets/`) || !html.includes('</head>') || html.includes('manifest.webmanifest')) throw Error('Unexpected index')
const diskPath = (url) => `${out}${url.slice(base.length)}`
const icons = []
for (const n of [192, 512]) {
  const src = `${base}icon-${n}.png`
  await writeFile(diskPath(src), icon(n))
  icons.push({ src, sizes: `${n}x${n}`, type: 'image/png' })
}
await writeFile(
  `${out}manifest.webmanifest`,
  JSON.stringify({
    id: base,
    name: '饭饭日记 · V0.2.1',
    short_name: 'FoodDay',
    start_url: base,
    scope: base,
    display: 'standalone',
    background_color: '#F7F3EA',
    theme_color: '#3F6B55',
    icons,
  }),
)
const registration = await readFile(new URL('register.js', import.meta.url), 'utf8')
await writeFile(`${out}register.js`, registration, { flag: 'wx' })
await writeFile(`${out}index.html`,html.replace('</head>',`<meta name="foodday-build" content="${build}"><link rel="manifest" href="${base}manifest.webmanifest"><script defer src="${base}register.js"></script></head>`))
await writeFile(`${out}.nojekyll`,'',{flag:'wx'})
const paths = (await readdir(out,{recursive:true,withFileTypes:true})).filter(f=>f.isFile() && f.name!=='.nojekyll').map(f=>{
  const name= relative(out,resolve(f.parentPath,f.name)).replaceAll('\\','/')
  if (!/^(?:index\.html|manifest\.webmanifest|icon-(192|512)\.png|register\.js|assets\/[a-zA-Z0-9_.-]+\.(?:js|css|svg|png|webp|jpg|woff2?))$/.test(name)) throw Error('Unexpected asset')
  return base+name
}).sort()
const worker = await readFile(new URL('worker.js', import.meta.url), 'utf8')
const hashes = {}
for (const path of paths) {
  hashes[path] = createHash('sha256').update(await readFile(diskPath(path))).digest('hex')
}
const fingerprint = createHash('sha256').update(worker).update(JSON.stringify(hashes)).digest('hex').slice(0, 16)
const version = `foodday-full-021-${fingerprint}`
await writeFile(
  diskPath(`${base}sw.js`),
  `const {base,build,version,hashes}=${JSON.stringify({base,build,version,hashes})};\n${worker}`,
  { flag: 'wx' },
)
console.log('PWA', build, version, paths.length, 'static files')

