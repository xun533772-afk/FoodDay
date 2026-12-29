import { validateOverride } from './ingredients.ts'
import type { Recipe } from './recipe-types.ts'

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'other'
export type MenuDraftStatus = 'draft' | 'planned' | 'shopping' | 'ready' | 'completed' | 'cancelled'

export interface MenuDraftItem {
  recipeId: string
  portionFactor: 0.75 | 1 | 1.25
  overrides: Readonly<
    Record<string, { quantity: number; unit: Recipe['ingredients'][number]['unit'] }>
  >
  addedAt: string
}

export interface MenuDraft {
  id: string
  ownerId: string | null
  clientUuid: string
  mealDate: string
  mealType: MealType
  people: number
  appetiteFactor: 0.8 | 1 | 1.2
  status: MenuDraftStatus
  version: number
  items: readonly MenuDraftItem[]
}

export function createMenuDraft(
  input: Pick<MenuDraft, 'id' | 'ownerId' | 'clientUuid' | 'mealDate' | 'mealType'> &
    Partial<Pick<MenuDraft, 'people' | 'appetiteFactor'>>,
): MenuDraft {
  const people = input.people ?? 2
  if (!Number.isInteger(people) || people < 1 || people > 99) throw new Error('用餐人数须为 1–99')
  return {
    id: input.id,
    ownerId: input.ownerId,
    clientUuid: input.clientUuid,
    mealDate: input.mealDate,
    mealType: input.mealType,
    people,
    appetiteFactor: input.appetiteFactor ?? 1,
    status: 'draft',
    version: 1,
    items: [],
  }
}

export function addRecipeToDraft(
  draft: MenuDraft,
  recipeId: string,
  addedAt = new Date().toISOString(),
): { draft: MenuDraft; added: boolean } {
  if (draft.status === 'cancelled' || draft.status === 'completed')
    throw new Error('当前菜单状态不允许加菜')
  if (draft.items.some((item) => item.recipeId === recipeId)) return { draft, added: false }
  const item: MenuDraftItem = { recipeId, portionFactor: 1, overrides: {}, addedAt }
  return {
    draft: { ...draft, version: draft.version + 1, items: [...draft.items, item] },
    added: true,
  }
}

export function removeRecipeFromDraft(draft: MenuDraft, recipeId: string): MenuDraft {
  if (!draft.items.some((dish) => dish.recipeId === recipeId)) return draft
  return removeRecipesFromDraft(draft, [recipeId])
}

export function removeRecipesFromDraft(draft: MenuDraft, ids: readonly string[]): MenuDraft {
  const selected = new Set(ids)
  const items = draft.items.filter((item) => !selected.has(item.recipeId))
  if (!selected.size || selected.size !== ids.length || draft.items.length - items.length !== selected.size)
    throw Error('所选菜品已变化，请重新选择')
  return { ...draft, version: draft.version + 1, items }
}

export function updateDraftPeople(
  draft: MenuDraft,
  people: number,
  choice?: 'keep' | 'reset',
): MenuDraft {
  if (!Number.isInteger(people) || people < 1 || people > 99) throw new Error('用餐人数须为 1–99')
  if (people === draft.people) return draft
  if (
    draft.items.some((item) => Object.keys(item.overrides).length) &&
    choice !== 'reset' &&
    choice !== 'keep'
  )
    throw Error('请先选择保留或重置手动用量')
  const items =
    choice === 'reset' ? draft.items.map((item) => ({ ...item, overrides: {} })) : draft.items
  return { ...draft, items, people, version: draft.version + 1 }
}

export function updateDraftAppetite(
  draft: MenuDraft,
  appetiteFactor: MenuDraft['appetiteFactor'],
): MenuDraft {
  return { ...draft, appetiteFactor, version: draft.version + 1 }
}

export function updateDraftPortion(
  draft: MenuDraft,
  recipeId: string,
  portionFactor: MenuDraftItem['portionFactor'],
): MenuDraft {
  if (!draft.items.some((item) => item.recipeId === recipeId)) throw new Error('菜谱不在当前菜单中')
  return {
    ...draft,
    version: draft.version + 1,
    items: draft.items.map((item) =>
      item.recipeId === recipeId ? { ...item, portionFactor } : item,
    ),
  }
}

export function updateDraftOverride(
  draft: MenuDraft,
  recipeId: string,
  ingredientId: string,
  override: MenuDraftItem['overrides'][string] | null,
): MenuDraft {
  if (!draft.items.some((item) => item.recipeId === recipeId)) throw new Error('菜谱不在当前菜单中')
  if (override !== null) validateOverride(override)
  return {
    ...draft,
    version: draft.version + 1,
    items: draft.items.map((item) => {
      if (item.recipeId !== recipeId) return item
      const overrides = { ...item.overrides }
      if (override) overrides[ingredientId] = override
      else delete overrides[ingredientId]
      return { ...item, overrides }
    }),
  }
}

export function cloneDraftForOwner(
  draft: MenuDraft,
  ownerId: string | null,
  id: string,
  clientUuid: string,
): MenuDraft {
  return {
    ...draft,
    id,
    clientUuid,
    ownerId,
    version: 1,
    items: draft.items.map((item) => ({ ...item, overrides: { ...item.overrides } })),
  }
}
