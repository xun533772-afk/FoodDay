import { publicRecipes, publicRecipeById, publicRecipeByLegacyId } from '../data/recipes.ts'
import type { Recipe, RecipeCategory, RecipeDraftInput } from './recipe-types.ts'

export interface RecipeFilter {
  minMinutes?: number | null
  maxMinutes?: number | null
  query?: string
  category?: RecipeCategory | null
  tags?: readonly string[]
  favoriteIds?: ReadonlySet<string>
  onlyFavorites?: boolean
}

export interface RecipeValidationIssue {
  recipeId: string
  field: string
  message: string
}

export const recipeCategories: readonly RecipeCategory[] = ['荤菜', '素菜/蛋类', '汤', '主食']

export const legacyDishes = publicRecipes.map((recipe) => ({ id: recipe.legacyId, name: recipe.name })) as readonly { id: number; name: string }[]

export function getRecipe(id: string): Recipe | undefined {
  return publicRecipeById.get(id)
}

export function getRecipeByLegacyId(legacyId: number): Recipe | undefined {
  return publicRecipeByLegacyId.get(legacyId)
}

export function searchRecipes(recipes: readonly Recipe[], query: string): readonly Recipe[] {
  const needle = query.trim().toLocaleLowerCase()
  if (!needle) return recipes
  return recipes.filter((recipe) => {
    const haystack = [
      recipe.name,
      recipe.description,
      recipe.category,
      ...recipe.tags,
      ...recipe.ingredients.flatMap((ingredient) => [ingredient.name, ...ingredient.aliases]),
    ].join(' ').toLocaleLowerCase()
    return haystack.includes(needle)
  })
}

export function filterRecipes(recipes: readonly Recipe[], filter: RecipeFilter = {}): readonly Recipe[] {
  const searched = searchRecipes(recipes, filter.query ?? '')
  const selectedTags = [...new Set((filter.tags ?? []).filter(Boolean))]
  return searched.filter((recipe) => {
    if (filter.minMinutes != null && recipe.minutes < filter.minMinutes) return false
    if (filter.maxMinutes != null && recipe.minutes > filter.maxMinutes) return false
    if (filter.category && recipe.category !== filter.category) return false
    if (selectedTags.length && !selectedTags.every((tag) => recipe.tags.includes(tag))) return false
    if (filter.onlyFavorites && !filter.favoriteIds?.has(recipe.id)) return false
    return true
  })
}

export function validateRecipeCatalog(recipes: readonly Recipe[] = publicRecipes): readonly RecipeValidationIssue[] {
  const issues: RecipeValidationIssue[] = []
  const ids = new Set<string>()
  const legacyIds = new Set<number>()
  const names = new Set<string>()
  for (const recipe of recipes) {
    const add = (field: string, message: string) => issues.push({ recipeId: recipe.id, field, message })
    if (ids.has(recipe.id)) add('id', '稳定 ID 重复')
    ids.add(recipe.id)
    if (legacyIds.has(recipe.legacyId)) add('legacyId', 'V0.1.0 菜谱 ID 映射重复')
    legacyIds.add(recipe.legacyId)
    if (names.has(recipe.name)) add('name', '菜名重复')
    names.add(recipe.name)
    if (!/^recipe-\d{3}$/.test(recipe.id)) add('id', '公共菜谱 ID 必须使用 recipe-三位数字格式')
    if (!recipe.name.trim()) add('name', '菜名不能为空')
    if (!recipeCategories.includes(recipe.category)) add('category', '主分类不在允许范围')
    if (!Number.isInteger(recipe.baseServings) || recipe.baseServings < 1) add('baseServings', '标准人数必须为正整数')
    if (!Number.isInteger(recipe.minutes) || recipe.minutes < 1) add('minutes', '烹饪时间必须为正整数')
    if (!recipe.ingredients.length) add('ingredients', '至少需要一个食材或调味料')
    if (!recipe.steps.length || recipe.steps.some((step) => !step.trim())) add('steps', '烹饪步骤不能为空')
    if (recipe.cover.status === 'local-original' && (!recipe.cover.path || recipe.cover.license !== 'original')) add('cover', '本地原创图片必须记录路径和 original 许可')
    if (recipe.nutrition.status === 'missing' && recipe.nutrition.perServing.kcal !== null) add('nutrition', '营养缺失时不能填写热量数值')
    const ingredientIds = new Set<string>()
    for (const ingredient of recipe.ingredients) {
      if (ingredientIds.has(ingredient.ingredientId)) add('ingredients', `食材重复：${ingredient.ingredientId}`)
      ingredientIds.add(ingredient.ingredientId)
      if (ingredient.quantity !== null && (!Number.isFinite(ingredient.quantity) || ingredient.quantity < 0)) add('ingredients', `用量非法：${ingredient.name}`)
      if (ingredient.quantity === null && ingredient.scalingRule !== 'to_taste') add('ingredients', `缺少用量或适量规则：${ingredient.name}`)
    }
  }
  if (recipes.length !== 50) issues.push({ recipeId: '*', field: 'catalog', message: `公共菜谱必须有 50 道，当前为 ${recipes.length} 道` })
  const groupCounts = new Map<Recipe['seedGroup'], number>()
  for (const recipe of recipes) groupCounts.set(recipe.seedGroup, (groupCounts.get(recipe.seedGroup) ?? 0) + 1)
  const expected: Record<Recipe['seedGroup'], number> = { 荤菜: 15, '素菜/蛋类': 15, 汤: 8, 主食: 6, 减脂特色: 6 }
  for (const [group, count] of Object.entries(expected) as [Recipe['seedGroup'], number][]) {
    if ((groupCounts.get(group) ?? 0) !== count) issues.push({ recipeId: '*', field: 'seedGroup', message: `${group} 应为 ${count} 道，当前为 ${groupCounts.get(group) ?? 0} 道` })
  }
  return issues
}

export function assertValidRecipeCatalog(recipes: readonly Recipe[] = publicRecipes): void {
  const issues = validateRecipeCatalog(recipes)
  if (issues.length) throw new Error(issues.map((issue) => `${issue.recipeId}.${issue.field}: ${issue.message}`).join('\n'))
}

export function copyRecipeToPrivate(recipe: Recipe, input: RecipeDraftInput & { id: string }): Recipe {
  if (!input.ownerId.trim()) throw new Error('私人菜谱必须关联用户')
  if (!input.id.trim()) throw new Error('私人菜谱必须有稳定 ID')
  if (input.baseServings < 1 || !Number.isInteger(input.baseServings)) throw new Error('标准人数必须为正整数')
  return {
    ...recipe,
    id: input.id,
    scope: 'private',
    seedGroup: recipe.seedGroup,
    ownerId: input.ownerId,
    sourceRecipeId: recipe.id,
    name: input.name.trim() || recipe.name,
    description: input.description?.trim() ?? recipe.description,
    category: input.category,
    tags: [...new Set(input.tags ?? recipe.tags)],
    baseServings: input.baseServings,
    minutes: input.minutes,
    difficulty: input.difficulty,
    ingredients: input.ingredients,
    steps: input.steps,
    cover: { status: 'pending', path: null, license: 'pending', attribution: null },
    seedVersion: 'private-copy-v0.2.0',
  }
}


