import type { SupabaseClient } from '@supabase/supabase-js'
import {
  validateSpace,
  amountsFor,
  type Draft,
  type Dish,
  type Space,
} from '../domain/workspace.ts'
import { shoppingRows, shoppingInputSignature, type ShoppingState } from '../domain/shopping.ts'
import {
  ensure,
  validate,
  receipt,
  same,
  uuid,
  SyncError,
  type Gateway,
  type Snapshot,
} from './commands.ts'

// HTTP errors are classified here. Never show backend messages, hints or request bodies.
function unwrap<T>(r: {
  data: T
  error: null | { message: string; code?: string }
  status?: number
}): NonNullable<T> {
  if (r.error) {
    const m = r.error.message
    if (
      [
        'version_conflict',
        'foodday_version_conflict',
        'template_conflict',
        'foodday_idempotency_conflict',
        'not_found',
        'foodday_recipe_not_found',
        'line_missing',
        'selection_changed',
        'duplicate',
      ].includes(m)
    )
      throw new SyncError('conflict')
    if (
      [
        'legacy_review_required',
        'shopping_mismatch',
        'stale_clear',
        'readback_loss',
        'snapshot_mismatch',
      ].includes(m)
    )
      throw new SyncError('review')
    if (r.status === 401 || r.status === 403 || r.error.code === '42501')
      throw new SyncError('auth')
    if (!r.status || r.status >= 500 || [408, 429].includes(r.status) || m === 'in_progress')
      throw new SyncError('retry')
    throw new SyncError('rejected')
  }
  ensure(r.data != null, 'incomplete')
  return r.data
}
const columns = {
  meal_plans:
    'id,owner_id,local_id,client_uuid,ordinal,meal_date,meal_type,people,appetite_factor,name,status,version',
  meal_plan_items:
    'id,owner_id,meal_plan_id,position,recipe_id,recipe_owner_id,recipe_snapshot,added_at,portion_factor,overrides,amounts,legacy_people,legacy_appetite',
  shopping_lists:
    'id,owner_id,meal_plan_id,status,version,cleared_signature,inventory_deduct_enabled',
  shopping_list_items:
    'id,owner_id,list_id,position,item_key,item_type,ingredient_id,ingredient_owner_id,name_snapshot,unit,required_qty,suggested_qty,planned_qty,available_qty_snapshot,checked,source_recipe_ids,source_snapshot,signature',
  recipes: 'id,owner_id,local_key,version,updated_at,archived_at',
  favorites: 'owner_id,recipe_id,recipe_owner_id,created_at',
} as const
type Table = keyof typeof columns
// Only the columns selected above participate in the projection. Numeric domains can arrive as strings.
type Line = ShoppingState['extras'][number]
type Owned = { owner_id: string }
type RecipeLink = { recipe_id: string; recipe_owner_id: string | null }
type Rows = {
  meal_plans: {
    id: string
    local_id: string
    client_uuid: string
    ordinal: number
    meal_date: string
    meal_type: Draft['mealType']
    people: number
    appetite_factor: string | number
    name: string
    status: Draft['status']
    version: number
  }
  meal_plan_items: RecipeLink & {
    id: string
    meal_plan_id: string
    position: number
    recipe_snapshot: Dish['snapshot']
    added_at: string
    portion_factor: number | string
    overrides: Dish['overrides']
    amounts: Dish['amounts']
    legacy_people: number | null
    legacy_appetite: string | number | null
  }
  shopping_lists: {
    id: string
    meal_plan_id: string
    status: string
    version: number
    cleared_signature: string | null
    inventory_deduct_enabled: boolean
  }
  shopping_list_items: {
    id: string
    list_id: string
    position: number
    item_key: string
    item_type: string
    ingredient_id: string | null
    ingredient_owner_id: string | null
    name_snapshot: string
    unit: Line['unit']
    required_qty: unknown
    suggested_qty: unknown
    planned_qty: unknown
    available_qty_snapshot: unknown
    checked: boolean
    source_recipe_ids: string[]
    source_snapshot: unknown
    signature: string
  }
  recipes: {
    id: string
    local_key: string
    version: number
    updated_at: string
    archived_at: string | null
  }
  favorites: RecipeLink & { created_at: string }
}
// Only trusted columns are queried. Verify completeness even if the deployment has a smaller page limit.
export function gateway(client: SupabaseClient, owner: string, active: () => boolean): Gateway {
  function api() {
    ensure(active() && uuid(owner), 'auth')
    return client.schema('public')
  }
  async function rows<T extends Table>(table: T) {
    const result: (Owned & Rows[T])[] = []
    let total: number | undefined
    do {
      const reply = await api()
        .from(table)
        .select(columns[table], { count: 'exact' })
        .eq('owner_id', owner)
        .order(table === 'favorites' ? 'recipe_id' : 'id')
        .range(result.length, result.length + 199)
      const batch = unwrap(reply) as unknown as (Owned & Rows[T])[]
      ensure(
        Array.isArray(batch) &&
          reply.count !== null &&
          Number.isSafeInteger(reply.count) &&
          (total === undefined || total === reply.count),
        'incomplete',
      )
      total = reply.count
      ensure(
        batch.every((x) => x.owner_id === owner) &&
          result.length + batch.length <= total &&
          (batch.length || result.length === total),
        'incomplete',
      )
      result.push(...batch)
    } while (result.length < total)
    ensure(
      new Set(result.map((x) => ('id' in x ? x.id : x.recipe_id))).size === total,
      'incomplete',
    )
    return result
  }
  const headers = async () => ({
    plans: await rows('meal_plans'),
    lists: await rows('shopping_lists'),
    refs: await rows('recipes'),
    likes: await rows('favorites'),
  })
  return {
    async write(q) {
      validate(owner, q)
      const reply = await api().rpc('api_write', { p_request: q })
      ensure(active(), 'auth')
      return receipt(q, unwrap(reply))
    },
    async read() {
      const head = await headers(),
        items = await rows('meal_plan_items'),
        lines = await rows('shopping_list_items')
      const out: Snapshot = { ids: {}, versions: {}, recipes: [], favorites: [], drafts: [] }
      const refs = head.refs
        .filter((r) => r.archived_at === null)
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      for (const ref of refs) {
        const recipe = unwrap(await api().rpc('fd_recipe', { ref: ref.id, who: owner }))
        ensure(
          recipe.ownerId === owner &&
            recipe.id === ref.local_key &&
            ref.id === `${owner}:${recipe.id}` &&
            Number.isSafeInteger(ref.version) &&
            ref.version >= 1,
          'incomplete',
        )
        out.recipes.push(recipe)
        out.versions[recipe.id] = ref.version
      }
      for (const like of [...head.likes].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
        ensure(like.recipe_owner_id === null || like.recipe_owner_id === owner, 'incomplete')
        const id =
          like.recipe_owner_id === null
            ? like.recipe_id
            : refs.find((r) => r.id === like.recipe_id)?.local_key
        ensure(id, 'incomplete')
        out.favorites.push(id)
      }
      const planIds = new Set(head.plans.map((p) => p.id))
      const listIds = new Set(head.lists.map((l) => l.id))
      ensure(
        items.every((i) => planIds.has(i.meal_plan_id)) &&
          head.lists.every((l) => planIds.has(l.meal_plan_id)) &&
          lines.every((l) => listIds.has(l.list_id)),
        'incomplete',
      )
      for (const m of [...head.plans]
        .filter((m) => m.status === 'draft')
        .sort((a, b) => Number(a.ordinal) - Number(b.ordinal))) {
        const lists = head.lists.filter((l) => l.meal_plan_id === m.id),
          l = lists[0]
        ensure(
          uuid(m.id) &&
            uuid(m.local_id) &&
            lists.length === 1 &&
            l.status === 'open' &&
            l.version === m.version &&
            Number.isSafeInteger(m.version) &&
            m.version >= 1 &&
            l.inventory_deduct_enabled === false,
          'incomplete',
        )
        const dishes: Dish[] = items
          .filter((i) => i.meal_plan_id === m.id)
          .sort((a, b) => a.position - b.position)
          .map((i) => {
            const snapshot = i.recipe_snapshot
            ensure(
              snapshot.ownerId === i.recipe_owner_id &&
                i.recipe_id === (snapshot.ownerId ? `${owner}:` : '') + snapshot.id,
              'incomplete',
            )
            const amounts = i.amounts.map(
              ({ ingredientId, unit, cooking, purchase }: Dish['amounts'][number]) => ({
                ingredientId,
                unit,
                cooking,
                purchase,
              }),
            )
            ensure(
              same(
                amounts,
                amountsFor(
                  snapshot,
                  i.legacy_people ?? m.people,
                  Number(i.legacy_appetite ?? m.appetite_factor) as Draft['appetiteFactor'],
                  Number(i.portion_factor) as Dish['portionFactor'],
                  i.overrides,
                ),
              ),
              'review',
            )
            return {
              recipeId: snapshot.id,
              snapshot,
              amounts,
              addedAt: new Date(i.added_at).toISOString(),
              overrides: i.overrides,
              portionFactor: Number(i.portion_factor) as Dish['portionFactor'],
              ...(i.legacy_people === null ? {} : { legacyPeople: i.legacy_people }),
              ...(i.legacy_appetite === null
                ? {}
                : { legacyAppetite: Number(i.legacy_appetite) as Draft['appetiteFactor'] }),
            }
          })
        const shop: ShoppingState = { marks: [], extras: [] }
        if (l.cleared_signature !== null) shop.clearedSignature = l.cleared_signature
        const stored = lines
          .filter((i) => i.list_id === l.id)
          .sort((a, b) => a.position - b.position)
        for (const x of stored) {
          ensure(x.available_qty_snapshot === null, 'review')
          if (x.item_type === 'extra') {
            const quantity = qty(x.suggested_qty)
            ensure(quantity !== null && quantity > 0, 'review')
            shop.extras.push({
              id: x.item_key,
              name: x.name_snapshot,
              unit: x.unit,
              quantity,
            })
          }
          if (x.checked || x.planned_qty !== null)
            shop.marks.push({
              key: x.item_key,
              signature: x.signature,
              checked: x.checked,
              planned: qty(x.planned_qty),
            })
        }
        const d: Draft = {
          id: m.local_id,
          clientUuid: m.client_uuid,
          ownerId: owner,
          mealDate: m.meal_date,
          mealType: m.meal_type,
          people: m.people,
          appetiteFactor: Number(m.appetite_factor) as Draft['appetiteFactor'],
          name: m.name,
          status: m.status,
          version: m.version,
          items: dishes,
          shopping: shop,
        }
        ensure(
          !shop.clearedSignature || shoppingInputSignature(d) === shop.clearedSignature,
          'review',
        )
        const projected = shoppingRows(d)
        ensure(
          projected.length === stored.length &&
            projected.every((r, i) => {
              const x = stored[i],
                who = !r.extra && r.ingredientId.startsWith('custom-') ? owner : null
              return same(
                [
                  r.key,
                  r.extra ? 'extra' : 'recipe',
                  r.extra ? null : (who ? `${who}:` : '') + r.ingredientId,
                  who,
                  r.name,
                  r.unit,
                  r.quantity,
                  r.suggested,
                  r.planned,
                  r.checked,
                  r.sourceRecipeIds,
                  r.sources,
                  r.signature,
                ],
                [
                  x.item_key,
                  x.item_type,
                  x.ingredient_id,
                  x.ingredient_owner_id,
                  x.name_snapshot,
                  x.unit,
                  qty(x.required_qty),
                  qty(x.suggested_qty),
                  qty(x.planned_qty),
                  x.checked,
                  x.source_recipe_ids,
                  x.source_snapshot,
                  x.signature,
                ],
              )
            }),
          'review',
        )
        out.ids[d.id] = m.id
        out.drafts.push(d)
      }
      ensure(same(head, await headers()) && active(), 'incomplete')
      if (out.drafts.length)
        validateSpace(
          { ...out, current: out.drafts[0].id, ownerId: owner, revision: 0 } satisfies Space,
          owner,
        )
      return out
    },
  }
}
function qty(v: unknown) {
  if (v === null) return null
  ensure(
    (typeof v === 'number' || (typeof v === 'string' && v.trim())) &&
      Number.isFinite(Number(v)) &&
      Number(v) >= 0,
    'review',
  )
  return Number(v)
}
