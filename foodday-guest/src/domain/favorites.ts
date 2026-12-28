import type { Recipe } from './recipe-types.ts'

export type FavoriteTransferChoice = 'keep-local' | 'keep-account' | 'merge'

export function toggleFavorite(favoriteIds: ReadonlySet<string>, recipeId: string): ReadonlySet<string> {
  const next = new Set(favoriteIds)
  if (next.has(recipeId)) next.delete(recipeId)
  else next.add(recipeId)
  return next
}

export function isFavorite(favoriteIds: ReadonlySet<string>, recipeId: string): boolean {
  return favoriteIds.has(recipeId)
}

export function filterFavoriteRecipes(recipes: readonly Recipe[], favoriteIds: ReadonlySet<string>): readonly Recipe[] {
  return recipes.filter((recipe) => favoriteIds.has(recipe.id))
}

export function previewFavoriteTransfer(localIds: ReadonlySet<string>, accountIds: ReadonlySet<string>) {
  const local = new Set(localIds)
  const account = new Set(accountIds)
  return {
    localOnly: [...local].filter((id) => !account.has(id)),
    accountOnly: [...account].filter((id) => !local.has(id)),
    common: [...local].filter((id) => account.has(id)),
    requiresConfirmation: true as const,
  }
}

export function transferFavorites(localIds: ReadonlySet<string>, accountIds: ReadonlySet<string>, choice: FavoriteTransferChoice): ReadonlySet<string> {
  if (choice === 'keep-local') return new Set(localIds)
  if (choice === 'keep-account') return new Set(accountIds)
  return new Set([...localIds, ...accountIds])
}
