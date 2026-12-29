import type { SupabaseClient } from '@supabase/supabase-js'
import type { settings } from '../kitchen.ts'
// 001 compatibility. Inserts use the database owner default. Optimistic updates require both filters.
export function savePreferences(
  client: SupabaseClient,
  owner: string,
  version: number | null,
  payload: ReturnType<typeof settings>,
) {
  const table = client.from('user_settings')
  const write =
    version === null
      ? table.insert(payload)
      : table.update(payload).eq('owner_id', owner).eq('version', version)
  return write.select('version').maybeSingle()
}
