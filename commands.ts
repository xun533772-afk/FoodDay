import type { Draft, Dish, Settings, Space } from '../domain/workspace.ts'
import type { Recipe } from '../domain/recipe-types.ts'
import type { ShoppingState } from '../domain/shopping.ts'
import { shoppingRows } from '../domain/shopping.ts'
import { uid } from '../domain/private-recipes.ts'

export type MenuAction =
  | { op: 'add'; recipeId: string; seedVersion: string; addedAt: string }
  | {
      op: 'legacy'
      recipeId: string
      seedVersion: string
      addedAt: string
      people: number
      appetite: number
      portion: number
      amounts: Dish['amounts']
    }
  | { op: 'settings'; patch: Partial<Settings>; choice: 'keep' | 'reset' }
  | { op: 'portion'; recipeId: string; value: Dish['portionFactor'] }
  | {
      op: 'override'
      recipeId: string
      ingredientId: string
      value: Dish['overrides'][string] | null
    }
  | { op: 'remove'; ids: string[] }
  | { op: 'mark'; itemKey: string; patch: { checked?: boolean; planned?: number | null } }
  | { op: 'extra'; item: ShoppingState['extras'][number] }
  | { op: 'removeExtra'; itemKey: string }
  | { op: 'clear' | 'delete' }
export type Command = { key: string } & (
  | { op: 'create'; draft: Draft }
  | { op: 'recipe'; recipe: Recipe; expected: number }
  | { op: 'favorite'; id: string; enabled: boolean }
  | { op: 'archive'; id: string; expected: number }
  | (MenuAction & { id: string; expected: number })
)
export type Receipt =
  { id: string; version: number } | { id: string; enabled: boolean } | { id: string; deleted: true }
export type Snapshot = {
  drafts: Draft[]
  favorites: string[]
  recipes: Recipe[]
  ids: Record<string, string>
  versions: Record<string, number>
}
export type Gateway = {
  write: (request: Command) => Promise<Receipt>
  read: () => Promise<Snapshot>
}
export const fields = {
  create: 'draft',
  recipe: 'recipe expected',
  favorite: 'id enabled',
  archive: 'id expected',
  add: 'id expected recipeId seedVersion addedAt',
  legacy: 'id expected recipeId seedVersion addedAt people appetite portion amounts',
  settings: 'id expected patch choice',
  portion: 'id expected recipeId value',
  override: 'id expected recipeId ingredientId value',
  remove: 'id expected ids',
  mark: 'id expected itemKey patch',
  extra: 'id expected item',
  removeExtra: 'id expected itemKey',
  clear: 'id expected',
  delete: 'id expected',
} satisfies Record<Command['op'], string>
export class SyncError extends Error {}
export function ensure(ok: unknown, reason = 'invalid'): asserts ok {
  if (!ok) throw new SyncError(reason)
}
export const nonempty = (x: unknown): x is string => typeof x === 'string' && !!x.trim()
export const uuid = (x: unknown): x is string =>
  nonempty(x) && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x)
export function encode(value: unknown): string {
  return JSON.stringify(value, (_, v) => {
    ensure(typeof v !== 'number' || Number.isFinite(v))
    return v
  })
}
export function same(a: unknown, b: unknown): boolean {
  const sort = (_: string, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v
  return JSON.stringify(a, sort) === JSON.stringify(b, sort)
}
export function validate(owner: string, q: Command) {
  ensure(uuid(owner) && q && Object.hasOwn(fields, q.op) && nonempty(q.key))
  ensure(
    same(Object.keys(q).sort(), ['key', 'op', ...fields[q.op].split(' ')].sort()) &&
      Object.values(q).every((v) => v !== undefined),
  )
  encode(q)
  if ('expected' in q)
    ensure(Number.isSafeInteger(q.expected) && q.expected >= (q.op === 'recipe' ? 0 : 1))
  if ('id' in q) ensure(q.op === 'favorite' || q.op === 'archive' ? nonempty(q.id) : uuid(q.id))
  if ('recipeId' in q) ensure(nonempty(q.recipeId))
  if ('itemKey' in q) ensure(nonempty(q.itemKey))
  switch (q.op) {
    case 'create':
      ensure(
        q.draft.ownerId === owner &&
          uuid(q.draft.id) &&
          uuid(q.draft.clientUuid) &&
          q.draft.version === 1 &&
          q.draft.items.length === 0 &&
          !q.draft.shopping,
      )
      break
    case 'recipe':
      ensure(q.recipe.ownerId === owner && q.recipe.scope === 'private' && nonempty(q.recipe.id))
      break
    case 'favorite':
      ensure(typeof q.enabled === 'boolean')
      break
    case 'add':
    case 'legacy':
      ensure(
        nonempty(q.seedVersion) &&
          nonempty(q.addedAt) &&
          Number.isFinite(Date.parse(q.addedAt)) &&
          new Date(q.addedAt).toISOString() === q.addedAt,
        'legacy_review_required',
      )
      break
    case 'portion':
      ensure([0.75, 1, 1.25].includes(q.value))
      break
    case 'remove':
      ensure(
        Array.isArray(q.ids) &&
          q.ids.length &&
          q.ids.every(nonempty) &&
          new Set(q.ids).size === q.ids.length,
      )
      break
    case 'override':
      ensure(
        nonempty(q.ingredientId) &&
          (q.value === null ||
            (Number.isFinite(q.value.quantity) && q.value.quantity >= 0 && nonempty(q.value.unit))),
      )
      break
    case 'mark':
      ensure(
        Object.keys(q.patch).length &&
          Object.keys(q.patch).every((k) =>
            k === 'checked'
              ? typeof q.patch.checked === 'boolean'
              : k === 'planned' &&
                (q.patch.planned === null ||
                  (typeof q.patch.planned === 'number' &&
                    Number.isFinite(q.patch.planned) &&
                    q.patch.planned >= 0)),
          ),
      )
      break
    case 'extra':
      ensure(
        uuid(q.item.id) &&
          nonempty(q.item.name) &&
          nonempty(q.item.unit) &&
          Number.isFinite(q.item.quantity) &&
          q.item.quantity > 0,
      )
      break
    case 'settings':
      ensure(
        ['keep', 'reset'].includes(q.choice) &&
          Object.keys(q.patch).length &&
          Object.keys(q.patch).every((k) => settingKeys.some((x) => x === k)),
      )
      break
  }
}
export function receipt(q: Command, r: Receipt) {
  ensure(r && nonempty(r.id) && Object.keys(r).length === 2, 'receipt')
  ensure(
    q.op === 'create' ? uuid(r.id) : r.id === (q.op === 'recipe' ? q.recipe.id : q.id),
    'receipt',
  )
  if (q.op === 'favorite') ensure('enabled' in r && r.enabled === q.enabled, 'receipt')
  else if (q.op === 'delete') ensure('deleted' in r && r.deleted === true, 'receipt')
  else ensure('version' in r && r.version === (q.op === 'create' ? 1 : q.expected + 1), 'receipt')
  return r
}
const settingKeys = ['name', 'mealDate', 'mealType', 'people', 'appetiteFactor'] as const
// Compare domain objects, never translate a saved snapshot into an editable template.
function changes(old: Draft, d: Draft): MenuAction[] {
  const actions: MenuAction[] = []
  const patch: Partial<Settings> = Object.fromEntries(
    settingKeys.filter((k) => old[k] !== d[k]).map((k) => [k, d[k]]),
  )
  if (
    old.items.some(
      (i) =>
        i.legacyPeople !== undefined &&
        d.items.some((j) => j.recipeId === i.recipeId && j.legacyPeople === undefined),
    )
  )
    patch.people = d.people
  if (
    old.items.some(
      (i) =>
        i.legacyAppetite !== undefined &&
        d.items.some((j) => j.recipeId === i.recipeId && j.legacyAppetite === undefined),
    )
  )
    patch.appetiteFactor = d.appetiteFactor
  const reset =
    patch.people !== undefined &&
    old.items.some((i) => Object.keys(i.overrides).length) &&
    d.items.every((i) => !Object.keys(i.overrides).length)
  if (Object.keys(patch).length)
    actions.push({ op: 'settings', patch, choice: reset ? 'reset' : 'keep' })
  const ids = old.items
    .filter((i) => !d.items.some((j) => j.recipeId === i.recipeId))
    .map((i) => i.recipeId)
  if (ids.length) actions.push({ op: 'remove', ids })
  for (const item of d.items) {
    const { recipeId, addedAt, snapshot, portionFactor, overrides } = item,
      prior = old.items.find((i) => i.recipeId === recipeId)
    if (!prior) {
      const base = { recipeId, addedAt, seedVersion: snapshot.seedVersion }
      if (item.legacyPeople !== undefined || item.legacyAppetite !== undefined) {
        ensure(
          snapshot.scope === 'public' && !Object.keys(overrides).length,
          'legacy_review_required',
        )
        actions.push({
          op: 'legacy',
          ...base,
          people: item.legacyPeople ?? d.people,
          appetite: item.legacyAppetite ?? d.appetiteFactor,
          portion: portionFactor,
          amounts: item.amounts,
        })
        continue
      }
      actions.push({ op: 'add', ...base })
    } else
      ensure(same(prior.snapshot, snapshot) && prior.addedAt === addedAt, 'legacy_review_required')
    if ((prior?.portionFactor ?? 1) !== portionFactor)
      actions.push({ op: 'portion', recipeId, value: portionFactor })
    const previous = reset ? {} : (prior?.overrides ?? {})
    for (const k of new Set([...Object.keys(previous), ...Object.keys(overrides)]))
      if (!same(previous[k], overrides[k]))
        actions.push({ op: 'override', recipeId, ingredientId: k, value: overrides[k] ?? null })
  }
  // Repricing and invalidation on menu edits are handled by the same server transaction.
  if (actions.length) return actions
  const before = old.shopping,
    after = d.shopping
  if (
    after?.clearedSignature &&
    (!before?.clearedSignature ||
      ((before.extras.length || before.marks.length) &&
        !after.extras.length &&
        !after.marks.length))
  )
    return [{ op: 'clear' }]
  for (const e of before?.extras ?? [])
    if (!after?.extras.some((x) => x.id === e.id))
      actions.push({ op: 'removeExtra', itemKey: e.id })
  for (const e of after?.extras ?? [])
    if (!before?.extras.some((x) => x.id === e.id)) actions.push({ op: 'extra', item: e })
  const rows = shoppingRows(old)
  for (const r of shoppingRows(d)) {
    const prev = rows.find((x) => x.key === r.key && x.signature === r.signature)
    if (!prev) continue
    if (prev.planned !== r.planned || prev.checked !== r.checked)
      actions.push({
        op: 'mark',
        itemKey: r.key,
        patch: {
          ...(prev.planned !== r.planned ? { planned: r.planned } : {}),
          ...(prev.checked !== r.checked ? { checked: r.checked } : {}),
        },
      })
  }
  return actions
}
export type Pending = { owner: string; local?: string; command: Command; wire?: string }
export function stage(old: Space, next: Space, versions: Record<string, number>) {
  ensure(old.ownerId, 'auth')
  const owner = old.ownerId
  ensure(next.ownerId === owner && next.revision === old.revision, 'stale')
  const jobs: Pending[] = []
  function add(command: Command, local?: string) {
    validate(owner, command)
    jobs.push({ owner, local, command })
  }
  for (const recipe of next.recipes)
    if (
      !same(
        old.recipes.find((r) => r.id === recipe.id),
        recipe,
      )
    ) {
      const expected = versions[recipe.id] ?? 0
      add({ key: uid(), op: 'recipe', recipe, expected })
      versions[recipe.id] = expected + 1
    }
  for (const r of old.recipes)
    if (!next.recipes.some((x) => x.id === r.id)) {
      add({ key: uid(), op: 'archive', id: r.id, expected: versions[r.id] })
      delete versions[r.id]
    }
  for (const id of new Set([...old.favorites, ...next.favorites])) {
    const enabled = next.favorites.includes(id)
    if (
      enabled !== old.favorites.includes(id) &&
      (!id.startsWith('private-') || next.recipes.some((r) => r.id === id))
    )
      add({ key: uid(), op: 'favorite', id, enabled })
  }
  for (const d of old.drafts)
    if (!next.drafts.some((x) => x.id === d.id))
      add({ key: uid(), op: 'delete', id: d.id, expected: d.version }, d.id)
  for (const d of next.drafts) {
    const before = old.drafts.find((x) => x.id === d.id)
    if (!before) {
      d.version = 1
      add({ key: uid(), op: 'create', draft: d })
      continue
    }
    let expected = before.version
    for (const action of changes(before, d))
      add({ ...action, key: uid(), id: d.id, expected: expected++ }, d.id)
    d.version = expected
  }
  return jobs
}
