import type { Recipe } from './recipe-types.ts'

export interface RecommendationFilters {
  category?: Recipe['category'] | null
  tags?: readonly string[]
  maxMinutes?: number | null
  quickOnly?: boolean
  excludeIds?: ReadonlySet<string>
  favoriteIds?: ReadonlySet<string>
  onlyFavorites?: boolean
}

export interface RecommendationContext {
  filters?: RecommendationFilters
  inventoryMatchIds?: ReadonlySet<string>
  expiringIngredientIds?: ReadonlySet<string>
  recentRecipeIds?: ReadonlySet<string>
  previousId?: string
  random?: () => number
}

export interface RecommendationResult {
  recipe: Recipe
  score: number
}

export function filterRecommendationCandidates(
  recipes: readonly Recipe[],
  filters: RecommendationFilters = {},
): readonly Recipe[] {
  const tags = [...new Set((filters.tags ?? []).filter(Boolean))]
  return recipes.filter((recipe) => {
    if (filters.category && recipe.category !== filters.category) return false
    if (tags.length && !tags.every((tag) => recipe.tags.includes(tag))) return false
    if (filters.maxMinutes != null && recipe.minutes > filters.maxMinutes) return false
    if (filters.quickOnly && !recipe.tags.includes('快手')) return false
    if (filters.excludeIds?.has(recipe.id)) return false
    if (filters.onlyFavorites && !filters.favoriteIds?.has(recipe.id)) return false
    return true
  })
}

function scoreRecipe(recipe: Recipe, context: RecommendationContext): number {
  let score = 1
  if (context.inventoryMatchIds?.has(recipe.id)) score += 5
  if (
    context.expiringIngredientIds &&
    recipe.ingredients.some((ingredient) =>
      context.expiringIngredientIds?.has(ingredient.ingredientId),
    )
  )
    score += 3
  if (context.recentRecipeIds?.has(recipe.id)) score -= 2
  if (recipe.tags.includes('快手')) score += 1
  if (recipe.tags.includes('减脂')) score += 0.5
  return Math.max(0.1, score)
}

export function recommendRecipes(
  recipes: readonly Recipe[],
  context: RecommendationContext = {},
  limit = 1,
): readonly RecommendationResult[] {
  if (!Number.isInteger(limit) || limit < 1) throw new Error('推荐数量必须为正整数')
  const candidates = filterRecommendationCandidates(recipes, context.filters)
  const random = context.random ?? Math.random
  const pool = candidates.map((recipe) => ({ recipe, score: scoreRecipe(recipe, context) }))
  const picked: RecommendationResult[] = []
  while (pool.length && picked.length < limit) {
    const options =
      pool.length > 1 && !picked.length
        ? pool.filter((i) => i.recipe.id !== context.previousId)
        : pool
    let draw = random() * options.reduce((total, i) => total + i.score, 0)
    const next =
      options.find((i) => {
        draw -= i.score
        return draw < 0
      }) ?? options[options.length - 1]
    picked.push(next)
    pool.splice(pool.indexOf(next), 1)
  }
  return picked
}

export function explainNoRecommendationCandidates(
  recipes: readonly Recipe[],
  context: RecommendationContext = {},
): string {
  const filters = context.filters ?? {}
  if (filters.category && !recipes.some((recipe) => recipe.category === filters.category))
    return `当前没有“${filters.category}”菜谱`
  if (filters.tags?.length) return `没有同时满足全部标签的菜谱：${filters.tags.join('、')}`
  if (filters.quickOnly || filters.maxMinutes != null)
    return '没有符合快手或时间限制的菜谱，请放宽时间条件'
  if (filters.onlyFavorites) return '当前收藏中没有符合条件的菜谱'
  if (filters.excludeIds?.size) return '候选菜谱都已加入当前菜单'
  return '当前没有可推荐的菜谱'
}
