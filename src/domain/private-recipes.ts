import { ingredientCatalog } from '../data/ingredients.ts'
import { ingredientUnits } from './ingredients.ts'
import { copyRecipeToPrivate, recipeCategories } from './recipes.ts'
import type { Recipe, RecipeIngredient, RecipeIngredientUnit } from './recipe-types.ts'

export function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const n = Math.floor(Math.random() * 16)
    return (c === 'x' ? n : (n & 3) | 8).toString(16)
  })
}
export function foodRow(item?: RecipeIngredient) {
  return {
    key: uid(),
    name: item?.name ?? '',
    amount: String(item?.quantity ?? ''),
    unit: item?.unit ?? ('g' as RecipeIngredientUnit),
    seasoning: item?.isSeasoning ?? false,
    original: item,
  }
}
export function formFor(source?: Recipe) {
  return {
    name: source?.name ?? '',
    description: source?.description ?? '',
    category: source?.category ?? recipeCategories[0],
    tags: source?.tags.join('、') ?? '',
    servings: String(source?.baseServings ?? 2),
    minutes: String(source?.minutes ?? ''),
    difficulty: source?.difficulty ?? 'easy',
    ingredients: source?.ingredients.map(foodRow) ?? [foodRow()],
    steps: source ? [...source.steps] : [''],
  }
}
export function buildPrivate(
  ownerId: string,
  form: ReturnType<typeof formFor>,
  source?: Recipe,
): Recipe {
  if (!ownerId.trim() || (source?.scope === 'private' && source.ownerId !== ownerId))
    throw Error('无权编辑这道菜')
  const name = form.name.trim(),
    baseServings = Number(form.servings),
    minutes = Number(form.minutes)
  if (!name) throw Error('请填写菜名')
  if (!Number.isInteger(baseServings) || baseServings < 1 || baseServings > 99)
    throw Error('标准人数须为 1–99 的整数')
  if (!Number.isSafeInteger(minutes) || minutes < 1) throw Error('烹饪时间须为正整数分钟')
  if (!recipeCategories.includes(form.category) || !['easy', 'medium'].includes(form.difficulty))
    throw Error('请选择分类和难度')
  const seen = new Set<string>()
  if (!form.ingredients.length) throw Error('请至少添加一项食材')
  const ingredients = form.ingredients.map((row, index): RecipeIngredient => {
    const name = row.name.trim(),
      unit = row.unit
    if (!name || !ingredientUnits.includes(unit))
      throw Error(`请检查第 ${index + 1} 项食材名称和单位`)
    const def = ingredientCatalog.find((i) => i.name === name || i.aliases.includes(name))
    const ingredientId = def?.id ?? `custom-${name.toLocaleLowerCase()}`
    if (seen.has(ingredientId)) throw Error(`食材重复，请合并${name}`)
    seen.add(ingredientId)
    const unknown = unit === '少许' || unit === '适量'
    const quantity = unknown ? null : Number(row.amount)
    if (quantity !== null && (!Number.isFinite(quantity) || quantity <= 0))
      throw Error(`请填写${name}的正数用量，或选择适量、少许`)
    const original =
      row.original?.ingredientId === ingredientId && row.original.unit === unit
        ? row.original
        : null
    return {
      ingredientId,
      name: def?.name ?? name,
      aliases: def?.aliases ?? [],
      unit,
      quantity,
      isSeasoning: row.seasoning,
      displayOrder: index,
      scalingRule: unknown ? 'to_taste' : original?.scalingRule === 'fixed' ? 'fixed' : 'linear',
      note: original?.note ?? null,
    }
  })
  const steps = form.steps.map((v) => v.trim())
  if (!steps.length || steps.some((v) => !v)) throw Error('请填写完整的烹饪步骤')
  const fields = {
    id: source?.scope === 'private' ? source.id : `private-${uid()}`,
    ownerId,
    name,
    category: form.category,
    description: form.description.trim(),
    tags: [...new Set(form.tags.split(/[、,，\s]+/).filter(Boolean))],
    baseServings,
    minutes,
    difficulty: form.difficulty,
    ingredients,
    steps,
  }
  const copy = source?.scope === 'public' ? copyRecipeToPrivate(source, fields) : null
  return {
    ...fields,
    scope: 'private',
    legacyId: 0,
    seedGroup: fields.category,
    sourceRecipeId: copy?.sourceRecipeId ?? source?.sourceRecipeId ?? null,
    seedVersion: uid(),
    archivedAt: null,
    cover: copy?.cover ?? { status: 'pending', path: null, license: 'pending', attribution: null },
    nutrition: {
      status: 'missing',
      source: null,
      perServing: { kcal: null, proteinG: null, carbohydrateG: null, fatG: null },
      note: '暂无可靠营养数据',
    },
  }
}
