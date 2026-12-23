export type RecipeScope = 'public' | 'private'
export type RecipeCategory = '荤菜' | '素菜/蛋类' | '汤' | '主食'
export type RecipeDifficulty = 'easy' | 'medium'
export type RecipeIngredientUnit =
  | '克' | '千克' | '毫升' | '升' | 'L' | '标准大勺' | '标准小勺' | '勺' | '瓶'
  | 'g'
  | 'kg'
  | '斤'
  | '两'
  | 'ml'
  | 'l'
  | '大勺'
  | '小勺'
  | '普通勺'
  | '个'
  | '片'
  | '根'
  | '瓣'
  | '把'
  | '块'
  | '张'
  | '条'
  | '包'
  | '适量'
  | '少许'
export type ScalingRule = 'linear' | 'fixed' | 'to_taste'

export interface RecipeCover {
  status: 'local-original' | 'pending'
  path: string | null
  license: 'original' | 'pending'
  attribution: string | null
}

export interface NutritionEstimate {
  status: 'estimated' | 'missing'
  source: string | null
  perServing: {
    kcal: number | null
    proteinG: number | null
    carbohydrateG: number | null
    fatG: number | null
  }
  note: string
}

export interface RecipeIngredient {
  ingredientId: string
  name: string
  aliases: readonly string[]
  quantity: number | null
  unit: RecipeIngredientUnit
  scalingRule: ScalingRule
  isSeasoning: boolean
  note: string | null
  displayOrder: number
}

export interface Recipe {
  id: string
  legacyId: number
  scope: RecipeScope
  seedGroup: '荤菜' | '素菜/蛋类' | '汤' | '主食' | '减脂特色'
  ownerId: string | null
  sourceRecipeId: string | null
  name: string
  description: string
  category: RecipeCategory
  tags: readonly string[]
  baseServings: number
  minutes: number
  difficulty: RecipeDifficulty
  ingredients: readonly RecipeIngredient[]
  steps: readonly string[]
  cover: RecipeCover
  nutrition: NutritionEstimate
  seedVersion: string
  archivedAt: string | null
}

export interface RecipeDraftInput {
  ownerId: string
  name: string
  description?: string
  category: RecipeCategory
  tags?: readonly string[]
  baseServings: number
  minutes: number
  difficulty: RecipeDifficulty
  ingredients: readonly RecipeIngredient[]
  steps: readonly string[]
}

