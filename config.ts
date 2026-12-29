export function publicConfig(url: string, key: string, origin: string) {
  if (![url, key, origin].some(Boolean)) return null
  if (
    !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) ||
    !/^sb_publishable_[a-zA-Z0-9_-]{16,}$/.test(key) ||
    !/^https:\/\/[a-z0-9][a-z0-9.-]+[a-z0-9]$/.test(origin) ||
    new URL(origin).origin !== origin ||
    origin === url
  )
    throw Error('Invalid public site configuration')
  return { url, key, origin }
}
export async function sessionToken(
  owner: string,
  active: () => boolean,
  read: () => Promise<{
    data: { session: { user: { id: string }; access_token: string } | null }
    error: unknown
  }>,
) {
  if (!active()) throw Error('session')
  const { data, error } = await read()
  if (error || !active() || data.session?.user.id !== owner || !data.session.access_token)
    throw Error('session')
  return data.session.access_token
}

// Keep verification local to this binding. A refreshed credential must be verified again.
export function verifiedReader(
  owner: string,
  active: () => boolean,
  read: Parameters<typeof sessionToken>[2],
  identify: (token: string) => Promise<string | undefined>,
) {
  let verified: string | undefined
  return async () => {
    const token = await sessionToken(owner, active, read)
    if (token !== verified) {
      if ((await identify(token)) !== owner || !active()) throw Error('session')
      if ((await sessionToken(owner, active, read)) !== token) throw Error('session')
      verified = token
    }
    if (!active()) throw Error('session')
    return token
  }
}
