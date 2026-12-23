import type { Recipe, RecipeIngredient, RecipeIngredientUnit } from './recipe-types.ts'

export type PortionFactor = 0.75 | 1 | 1.25
export type AppetiteFactor = 0.8 | 1 | 1.2

type UnitDimension = 'mass' | 'volume' | 'count' | 'unknown'
const unitInfo: Record<
  RecipeIngredientUnit,
  { dimension: UnitDimension; factor: number; baseUnit: RecipeIngredientUnit }
> = {
  克: { dimension: 'mass', factor: 1, baseUnit: 'g' },
  千克: { dimension: 'mass', factor: 1000, baseUnit: 'g' },
  毫升: { dimension: 'volume', factor: 1, baseUnit: 'ml' },
  升: { dimension: 'volume', factor: 1000, baseUnit: 'ml' },
  L: { dimension: 'volume', factor: 1000, baseUnit: 'ml' },
  标准大勺: { dimension: 'volume', factor: 15, baseUnit: 'ml' },
  标准小勺: { dimension: 'volume', factor: 5, baseUnit: 'ml' },
  勺: { dimension: 'unknown', factor: 1, baseUnit: '普通勺' },
  瓶: { dimension: 'count', factor: 1, baseUnit: '瓶' },
  g: { dimension: 'mass', factor: 1, baseUnit: 'g' },
  kg: { dimension: 'mass', factor: 1000, baseUnit: 'g' },
  斤: { dimension: 'mass', factor: 500, baseUnit: 'g' },
  两: { dimension: 'mass', factor: 50, baseUnit: 'g' },
  ml: { dimension: 'volume', factor: 1, baseUnit: 'ml' },
  l: { dimension: 'volume', factor: 1000, baseUnit: 'ml' },
  大勺: { dimension: 'volume', factor: 15, baseUnit: 'ml' },
  小勺: { dimension: 'volume', factor: 5, baseUnit: 'ml' },
  普通勺: { dimension: 'unknown', factor: 1, baseUnit: '普通勺' },
  个: { dimension: 'count', factor: 1, baseUnit: '个' },
  片: { dimension: 'count', factor: 1, baseUnit: '片' },
  根: { dimension: 'count', factor: 1, baseUnit: '根' },
  瓣: { dimension: 'count', factor: 1, baseUnit: '瓣' },
  把: { dimension: 'count', factor: 1, baseUnit: '把' },
  块: { dimension: 'count', factor: 1, baseUnit: '块' },
  张: { dimension: 'count', factor: 1, baseUnit: '张' },
  条: { dimension: 'count', factor: 1, baseUnit: '条' },
  包: { dimension: 'count', factor: 1, baseUnit: '包' },
  适量: { dimension: 'unknown', factor: 1, baseUnit: '适量' },
  少许: { dimension: 'unknown', factor: 1, baseUnit: '少许' },
}

export interface ScaledIngredientNeed {
  recipeId: string
  ingredient: RecipeIngredient
  quantity: number | null
  unit: RecipeIngredientUnit
  status: 'known' | 'unknown'
}

export interface IngredientNeedInput {
  ingredient: RecipeIngredient
  recipeId: string
  recipeServings: number
  people: number
  appetiteFactor: AppetiteFactor
  portionFactor: PortionFactor
  override?: { quantity: number; unit: RecipeIngredientUnit } | null
}

export interface AggregatedIngredientNeed {
  ingredientId: string
  name: string
  unit: RecipeIngredientUnit
  quantity: number | null
  status: 'known' | 'unknown' | 'incompatible-unit'
  sourceRecipeIds: readonly string[]
  note: string | null
}

function validQuantity(value: number) {
  if (!Number.isFinite(value) || value < 0) throw Error('用量必须为非负有限数字')
  return value
}

// Keep intermediate precision through aggregation. Remove floating point noise at the boundary.
function clean(value: number) {
  return Number(validQuantity(value).toPrecision(15))
}

export function validateOverride(value: NonNullable<IngredientNeedInput['override']>) {
  validQuantity(value.quantity)
  if (!unitInfo[value.unit] || unitInfo[value.unit].dimension === 'unknown')
    throw Error('请指定明确的用量单位')
}

export function scaleIngredient(input: IngredientNeedInput): ScaledIngredientNeed {
  const { ingredient, recipeId, people, recipeServings, appetiteFactor, portionFactor, override } =
    input
  if (!Number.isInteger(people) || people < 1 || people > 99) throw Error('用餐人数须为 1–99')
  if (!Number.isInteger(recipeServings) || recipeServings < 1) throw Error('标准人数须为正整数')
  if (![0.8, 1, 1.2].includes(appetiteFactor) || ![0.75, 1, 1.25].includes(portionFactor))
    throw Error('食量或份量系数无效')
  if (override) {
    validateOverride(override)
    return {
      recipeId,
      ingredient,
      quantity: override.quantity,
      unit: override.unit,
      status: 'known',
    }
  }
  const { unit, quantity, scalingRule } = ingredient
  if (quantity !== null) validQuantity(quantity)
  if (quantity === null || scalingRule === 'to_taste' || unit === '少许' || unit === '适量') {
    return { recipeId, ingredient, quantity: null, unit, status: 'unknown' }
  }
  const amount =
    scalingRule === 'fixed'
      ? quantity
      : clean(quantity * people * appetiteFactor * portionFactor) / recipeServings
  return {
    recipeId,
    ingredient,
    quantity: amount,
    unit,
    status: unitInfo[unit].dimension === 'unknown' ? 'unknown' : 'known',
  }
}

export function scaleRecipe(
  recipe: Recipe,
  people: number,
  appetiteFactor: AppetiteFactor = 1,
  portionFactor: PortionFactor = 1,
  overrides: ReadonlyMap<string, { quantity: number; unit: RecipeIngredientUnit }> = new Map(),
): readonly ScaledIngredientNeed[] {
  if (!Number.isInteger(people) || people < 1 || people > 99) throw new Error('用餐人数须为 1–99')
  return recipe.ingredients.map((ingredient) =>
    scaleIngredient({
      recipeId: recipe.id,
      ingredient,
      recipeServings: recipe.baseServings,
      people,
      appetiteFactor,
      portionFactor,
      override: overrides.get(ingredient.ingredientId) ?? null,
    }),
  )
}

export function convertQuantity(
  quantity: number,
  from: RecipeIngredientUnit,
  to: RecipeIngredientUnit,
): number | null {
  validQuantity(quantity)
  const a = unitInfo[from],
    b = unitInfo[to]
  if (!a || !b || a.dimension === 'unknown' || a.baseUnit !== b.baseUnit) return null
  return clean((quantity * a.factor) / b.factor)
}

export function aggregateIngredientNeeds(
  needs: readonly ScaledIngredientNeed[],
): readonly AggregatedIngredientNeed[] {
  const groups = new Map<string, AggregatedIngredientNeed>()
  const units = new Map<string, Set<RecipeIngredientUnit>>()
  const corrections = new Map<string, number>()
  for (const { ingredient, quantity, unit, recipeId, status } of needs) {
    const { ingredientId, name } = ingredient
    const info = unitInfo[unit]
    if (quantity !== null) validQuantity(quantity)
    const unknown = status === 'unknown' || quantity === null || info.dimension === 'unknown'
    const base = unknown ? unit : info.baseUnit
    const key = [ingredientId, base, unknown].join('|')
    let row = groups.get(key)
    if (!row) {
      row = {
        ingredientId,
        name,
        unit: base,
        quantity: null,
        status: unknown ? 'unknown' : 'known',
        sourceRecipeIds: [],
        note: unknown ? '用量或容量不确定，需手动补足' : null,
      }
      groups.set(key, row)
    }
    if (!row.sourceRecipeIds.includes(recipeId))
      row.sourceRecipeIds = [...row.sourceRecipeIds, recipeId]
    if (unknown || quantity === null) continue
    const set = units.get(ingredientId) ?? new Set<RecipeIngredientUnit>()
    set.add(base)
    units.set(ingredientId, set)
    // Compensated summation avoids accumulating per-dish rounding errors.
    const previous = row.quantity ?? 0
    const increment = quantity * info.factor - (corrections.get(key) ?? 0)
    row.quantity = previous + increment
    corrections.set(key, row.quantity - previous - increment)
  }
  for (const row of groups.values()) {
    if (row.quantity === null) continue
    row.quantity = clean(row.quantity)
    if ((units.get(row.ingredientId)?.size ?? 0) > 1) {
      row.status = 'incompatible-unit'
      row.note = '同一食材存在无法换算的单位，已分开列项'
    }
  }
  return [...groups.values()]
}

export function purchaseBreakdown(
  required: number | null,
  unit: RecipeIngredientUnit,
  available?: number | null,
): { deducted: number | null; gap: number | null; suggested: number | null } {
  if (available != null) validQuantity(available)
  if (required !== null) validQuantity(required)
  const dimension = unitInfo[unit].dimension
  if (required === null || dimension === 'unknown' || available === null)
    return { deducted: null, gap: null, suggested: null }
  const deducted = available === undefined ? null : Math.min(required, available)
  const gap = clean(deducted === null ? required : required - deducted)
  return { deducted, gap, suggested: dimension === 'count' ? Math.ceil(gap) : gap }
}

export function suggestPurchaseQuantity(
  required: number | null,
  available: number | null,
  closedInventoryDeduction = false,
  unit: RecipeIngredientUnit = 'g',
): number | null {
  return purchaseBreakdown(required, unit, closedInventoryDeduction ? undefined : available)
    .suggested
}

// Omitted stock means a single-dish preview without inventory deduction.
export function purchasePlan(
  cooking: number | null,
  unit: RecipeIngredientUnit,
  available?: number | null,
) {
  return {
    cooking,
    purchase: suggestPurchaseQuantity(cooking, available ?? null, available === undefined, unit),
  }
}

export const ingredientUnits = Object.keys(unitInfo) as RecipeIngredientUnit[]
export const exactUnits = ingredientUnits.filter((u) => unitInfo[u].dimension !== 'unknown')

