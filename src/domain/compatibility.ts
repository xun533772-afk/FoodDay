import { getRecipeByLegacyId } from './recipes.ts'
import { createMenuDraft, addRecipeToDraft, type MenuDraft, type MealType } from './menu-types.ts'

export interface LegacyMenuMigrationResult {
  recipeIds: readonly string[]
  unknownLegacyIds: readonly number[]
}

export function migrateLegacyPickedIds(legacyIds: readonly number[]): LegacyMenuMigrationResult {
  const recipeIds: string[] = []
  const unknownLegacyIds: number[] = []
  for (const legacyId of legacyIds) {
    const recipe = getRecipeByLegacyId(legacyId)
    if (!recipe) {
      unknownLegacyIds.push(legacyId)
      continue
    }
    if (!recipeIds.includes(recipe.id)) recipeIds.push(recipe.id)
  }
  return { recipeIds, unknownLegacyIds }
}

export function migrateLegacyMenu(input: {
  legacyIds: readonly number[]
  id: string
  clientUuid: string
  ownerId: string | null
  mealDate: string
  mealType: MealType
  people?: number
  appetiteFactor?: MenuDraft['appetiteFactor']
}): { draft: MenuDraft; unknownLegacyIds: readonly number[] } {
  const migration = migrateLegacyPickedIds(input.legacyIds)
  let draft = createMenuDraft({
    id: input.id,
    clientUuid: input.clientUuid,
    ownerId: input.ownerId,
    mealDate: input.mealDate,
    mealType: input.mealType,
    people: input.people,
    appetiteFactor: input.appetiteFactor,
  })
  for (const recipeId of migration.recipeIds) draft = addRecipeToDraft(draft, recipeId, 'legacy-v0.1.0').draft
  return { draft, unknownLegacyIds: migration.unknownLegacyIds }
}
