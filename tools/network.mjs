// HTTP samples only. Does not infer carrier, location, or production availability.
const sites = ['https://github.com/', 'https://www.supabase.com/']
for (const site of process.argv.slice(2)) {
  if (!/^https:\/\/[\da-z.-]+(?::\d+)?\/?$/.test(site))
    throw Error('Expected a public HTTPS origin')
  sites.push(site)
}
console.log(new Date().toISOString(), process.platform)
await Promise.all(sites.map(async (site) => {
  const start = performance.now()
  try {
    const response = await fetch(site, { signal: AbortSignal.timeout(12000), redirect: 'manual' })
    const size = (await response.arrayBuffer()).byteLength
    console.log(site, response.status, `${size} bytes`, Math.round(performance.now() - start), 'ms')
  } catch (error) {
    console.log(site, error.cause?.code || error.name, Math.round(performance.now() - start), 'ms')
  }
}))
