import type {ShoppingState} from './shopping.ts'
import { getRecipe, getRecipeByLegacyId } from './recipes.ts'
import {
  purchasePlan,
  scaleRecipe,
  type AppetiteFactor,
  type PortionFactor,
} from './ingredients.ts'
import {
  addRecipeToDraft,
  createMenuDraft,
  updateDraftPeople,
  updateDraftOverride,
  updateDraftPortion,
  removeRecipeFromDraft,
  removeRecipesFromDraft,
  type MenuDraft,
  type MenuDraftItem,
} from './menu.ts'
import { transferFavorites, type FavoriteTransferChoice } from './favorites.ts'
import type { Recipe, RecipeIngredientUnit } from './recipe-types.ts'
import { uid } from './private-recipes.ts'
export { buildPrivate, formFor } from './private-recipes.ts'
export const meals = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', other: '其他' }
type Amount = {
  ingredientId: string
  unit: RecipeIngredientUnit
  cooking: number | null
  purchase: number | null
}
export type Dish = MenuDraftItem & {
  snapshot: Recipe
  amounts: Amount[]
  legacyPeople?: number
  legacyAppetite?: AppetiteFactor
}
export type Draft = Omit<MenuDraft, 'items'> & { name: string; items: Dish[]; shopping?: ShoppingState }
export type Settings = Pick<Draft, 'name' | 'mealDate' | 'mealType' | 'people' | 'appetiteFactor'>
export interface Space {
  ownerId: string | null
  revision: number
  drafts: Draft[]
  current: string
  recipes: Recipe[]
  favorites: string[]
}
export function makeDraft(
  ownerId: string | null,
  people: number,
  appetiteFactor: AppetiteFactor,
  name = '今天的菜单',
): Draft {
  const now = new Date(),
    mealDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  return {
    ...createMenuDraft({
      id: uid(),
      clientUuid: uid(),
      ownerId,
      mealDate,
      mealType: 'dinner',
      people,
      appetiteFactor,
    }),
    name,
    items: [],
  }
}
export function initialSpace(
  ownerId: string | null,
  people: number,
  appetite: AppetiteFactor,
): Space {
  const first = makeDraft(ownerId, people, appetite)
  return { ownerId, revision: 0, drafts: [first], current: first.id, recipes: [], favorites: [] }
}
export function checkOwner(recipe: Recipe, owner: string | null) {
  if (
    recipe.scope !== 'private' ||
    !owner ||
    recipe.ownerId !== owner ||
    !recipe.id.startsWith('private-')
  )
    throw Error('私人菜谱归属不符')
}
function visible(recipe: Recipe, owner: string | null) {
  if (recipe.scope === 'public' && recipe.ownerId === null && getRecipe(recipe.id)) return
  checkOwner(recipe, owner)
}
function checkSettings(d: Settings) {
  if (!d.name.trim()) throw Error('请填写菜单名称')
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(d.mealDate) ||
    !Number.isFinite(Date.parse(d.mealDate)) ||
    new Date(d.mealDate).toISOString().slice(0, 10) !== d.mealDate
  )
    throw Error('请填写有效日期，如 2026-12-22')
  if (!Object.hasOwn(meals, d.mealType) || ![0.8, 1, 1.2].includes(d.appetiteFactor))
    throw Error('请选择餐别和食量')
}
export function validateSpace(space: Space, owner: string | null) {
  if (
    space.ownerId !== owner ||
    !Number.isSafeInteger(space.revision) ||
    !space.drafts.some((d) => d.id === space.current) ||
    new Set(space.drafts.map((d) => d.id)).size !== space.drafts.length
  )
    throw Error('菜单记录异常')
  for (const r of space.recipes) checkOwner(r, owner)
  for (const f of space.favorites)
    if (!getRecipe(f) && !space.recipes.some((r) => r.id === f)) throw Error('收藏归属异常')
  for (const d of space.drafts) {
    checkSettings(d)
    if (
      d.ownerId !== owner ||
      d.status !== 'draft' ||
      !Number.isInteger(d.people) ||
      d.people < 1 ||
      d.people > 99 ||
      new Set(d.items.map((i) => i.recipeId)).size !== d.items.length
    )
      throw Error('草稿归属或内容异常')
    for (const i of d.items) {
      visible(i.snapshot, owner)
      if (
        i.recipeId !== i.snapshot.id ||
        !Array.isArray(i.amounts) ||
        ![0.75, 1, 1.25].includes(i.portionFactor)
      )
        throw Error('菜品快照异常')
    }
  }
}
export function saveTemplate(space: Space, r: Recipe) {
  checkOwner(r, space.ownerId)
  return { ...space, recipes: [r, ...space.recipes.filter((i) => i.id !== r.id)] }
}
export function dropTemplate(space: Space, id: string) {
  const recipe = space.recipes.find((i) => i.id === id)
  if (!recipe) throw Error('仅能删除自己的私人菜谱')
  checkOwner(recipe, space.ownerId)
  return {
    ...space,
    recipes: space.recipes.filter((i) => i.id !== id),
    favorites: space.favorites.filter((f) => f !== id),
  }
}
export function transfer(space: Space, guest: string[], choice: FavoriteTransferChoice) {
  if (
    !space.ownerId ||
    guest.some((id) => !getRecipe(id)) ||
    !['keep-local', 'keep-account', 'merge'].includes(choice)
  )
    throw Error('请确认收藏来源和处理方式')
  return {
    ...space,
    favorites: [...transferFavorites(new Set(guest), new Set(space.favorites), choice)],
  }
}
export function amountsFor(
  recipe: Recipe,
  people: number,
  appetite: AppetiteFactor,
  portion: PortionFactor,
  overrides: Dish['overrides'] = {},
) {
  return scaleRecipe(recipe, people, appetite, portion, new Map(Object.entries(overrides))).map(
    ({ ingredient, quantity, unit }) => ({
      ingredientId: ingredient.ingredientId,
      unit,
      ...purchasePlan(quantity, unit),
    }),
  )
}
// The base menu reducers preserve extended fields on their immutable item copies.
function recalc(d: MenuDraft, only?: string): Draft {
  const draft = d as Draft
  return {
    ...draft,
    items: draft.items.map((i) =>
      only && i.recipeId !== only
        ? i
        : {
            ...i,
            amounts: amountsFor(
              i.snapshot,
              i.legacyPeople ?? d.people,
              i.legacyAppetite ?? d.appetiteFactor,
              i.portionFactor,
              i.overrides,
            ),
          },
    ),
  }
}
export function addDish(d: Draft, r: Recipe, portion: PortionFactor = 1): Draft {
  visible(r, d.ownerId)
  const { draft, added } = addRecipeToDraft(d, r.id)
  if (!added) return d
  const item = draft.items[draft.items.length - 1]
  return {
    ...d,
    version: draft.version,
    items: [
      ...d.items,
      {
        ...item,
        portionFactor: portion,
        snapshot: JSON.parse(JSON.stringify(r)),
        amounts: amountsFor(r, d.people, d.appetiteFactor, portion),
      },
    ],
  }
}
export function removeDish(d: Draft, id: string) {
  return removeRecipeFromDraft(d, id) as Draft
}
export function removeDishes(d: Draft, ids: readonly string[]) {
  return removeRecipesFromDraft(d, ids) as Draft
}
export function setPortion(d: Draft, id: string, portion: PortionFactor) {
  return recalc(updateDraftPortion(d, id, portion), id)
}
export function setOverride(
  d: Draft,
  id: string,
  key: string,
  value: Dish['overrides'][string] | null,
) {
  if (
    !d.items
      .find((i) => i.recipeId === id)
      ?.snapshot.ingredients.some((i) => i.ingredientId === key)
  )
    throw Error('该菜品中没有这项食材')
  return recalc(updateDraftOverride(d, id, key, value), id)
}
export function applySettings(
  d: Draft,
  partial: Partial<Settings>,
  choice?: 'keep' | 'reset',
): Draft {
  const next = { ...d, ...partial }
  checkSettings(next)
  const people =
      next.people !== d.people ||
      (partial.people !== undefined && d.items.some((i) => i.legacyPeople !== undefined)),
    appetite =
      next.appetiteFactor !== d.appetiteFactor ||
      (partial.appetiteFactor !== undefined && d.items.some((i) => i.legacyAppetite !== undefined))
  const changed = updateDraftPeople(
    people && next.people === d.people
      ? {
          ...d,
          people: d.items.find((i) => i.legacyPeople !== undefined)?.legacyPeople ?? d.people,
        }
      : d,
    next.people,
    choice,
  ) as Draft
  const saved = { ...next, name: next.name.trim(), version: d.version + 1, items: changed.items }
  if (!people && !appetite) return saved
  return recalc({
    ...saved,
    items: saved.items.map((i) => ({
      ...i,
      legacyPeople: people ? undefined : i.legacyPeople,
      legacyAppetite: appetite ? undefined : i.legacyAppetite,
    })),
  })
}
export function restoreLegacy(space: Space, values: unknown[], favorites: string[]): Space {
  let draft = space.drafts[0]
  for (const raw of values) {
    const item = raw as {
      id: string
      people: number
      appetite: AppetiteFactor
      portion: PortionFactor
      amounts?: Amount[]
    }
    const r =
      typeof raw === 'number'
        ? getRecipeByLegacyId(raw)
        : getRecipe(typeof raw === 'string' ? raw : item?.id)
    if (!r) continue
    const saved = typeof raw === 'object' && raw !== null
    const people = saved ? item.people : draft.people,
      appetite = saved ? item.appetite : draft.appetiteFactor
    if (!draft.items.length) draft = { ...draft, people, appetiteFactor: appetite }
    const added = addDish(draft, r, saved ? item.portion : 1)
    if (added === draft) continue
    const last = added.items[added.items.length - 1]
    last.legacyPeople = people === draft.people ? undefined : people
    last.legacyAppetite = appetite === draft.appetiteFactor ? undefined : appetite
    last.amounts = amountsFor(r, people, appetite, last.portionFactor)
    if (saved && Array.isArray(item.amounts)) last.amounts = item.amounts
    draft = added
  }
  return {
    ...space,
    drafts: [draft],
    favorites: [...new Set(favorites.filter((id) => getRecipe(id)))],
  }
}
