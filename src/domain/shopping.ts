import { ingredientById } from '../data/ingredients.ts'
import {
  aggregateIngredientNeeds,
  convertQuantity,
  exactUnits,
  ingredientUnits,
  purchaseBreakdown,
  type ScaledIngredientNeed,
} from './ingredients.ts'
import type { RecipeIngredientUnit as Unit } from './recipe-types.ts'
import type { Draft } from './workspace.ts'
import { uid } from './private-recipes.ts'

type Mark = { key: string; signature: string; checked: boolean; planned: number | null }
export type ShoppingState = { marks: Mark[]; extras: ReturnType<typeof extraItem>[]; clearedSignature?: string }
export type Stock = Readonly<Record<string, { quantity: number | null; unit: Unit }>>
export function extraItem(name: string, quantity: number, unit: Unit) {
  if (!name.trim() || !Number.isFinite(quantity) || quantity <= 0 || !exactUnits.includes(unit))
    throw Error('请填写名称、正数和明确单位')
  return { id: uid(), name: name.trim(), quantity, unit }
}
export function displayAmount(n: number | null, unit: Unit) {
  if (n === null) return ['适量', '少许'].includes(unit) ? unit : `待核对（${unit}）`
  return `${n > 0 && n < 0.001 ? '<0.001' : Number(n.toFixed(3))} ${unit}`
}
function category(id: string, seasoning: boolean) {
  const group = ingredientById.get(id)?.category
  if (seasoning || group === '调味') return '调味料'
  if (group === '蛋奶') return id === 'milk' ? '乳品' : '蛋类'
  return group === '肉禽' ? '肉类' : (group ?? '其他')
}
// Use the saved dish and its cooking amounts. Alias resolution happens when the ingredient is saved.
export function shoppingInputSignature(d: Draft) {
  return JSON.stringify(
    d.items.map((item) => ({
      recipeId: item.recipeId,
      seedVersion: item.snapshot.seedVersion,
      amounts: item.amounts,
    })),
  )
}
export function shoppingRows(d: Draft, stock?: Stock) {
  const cleared = d.shopping?.clearedSignature === shoppingInputSignature(d)
  const needs: ScaledIngredientNeed[] = cleared ? [] : d.items.flatMap((dish) =>
    dish.snapshot.ingredients.map((ingredient) => {
      const saved = dish.amounts.find((a) => a.ingredientId === ingredient.ingredientId)
      const unit = saved?.unit ?? ingredient.unit
      const quantity = saved?.cooking ?? null
      if (!ingredientUnits.includes(unit)) throw Error('快照单位异常，请检查菜品用量')
      return {
        ingredient,
        recipeId: dish.recipeId,
        quantity,
        unit,
        status: quantity === null ? ('unknown' as const) : ('known' as const),
      }
    }),
  )
  const rows = aggregateIngredientNeeds(needs).map((row) => {
    const { ingredientId: id, unit, quantity } = row
    const sources = row.sourceRecipeIds.map((recipeId) => {
      const dish = d.items.find((i) => i.recipeId === recipeId)
      const need = needs.find((n) => n.recipeId === recipeId && n.ingredient.ingredientId === id)
      if (!dish || !need) throw Error('缺少来源快照')
      return {
        recipeId,
        name: dish.snapshot.name,
        standard: need.ingredient.quantity,
        standardUnit: need.ingredient.unit,
        servings: dish.snapshot.baseServings,
        cooking: need.quantity,
        unit: need.unit,
        manual: !!dish.overrides[id],
        seasoning: need.ingredient.isSeasoning,
      }
    })
    const entry = stock && Object.hasOwn(stock, id) ? stock[id] : undefined
    const available =
      entry?.quantity == null ? null : convertQuantity(entry.quantity, entry.unit, unit)
    const reason = !stock
      ? '未进行库存抵扣'
      : quantity === null
        ? '用量不确定'
        : entry?.quantity == null
          ? '无库存数据'
          : available === null
            ? '库存单位不兼容'
            : '测试库存'
    return {
      ...row,
      ...purchaseBreakdown(quantity, unit, stock ? available : undefined),
      available,
      reason,
      sources,
      group: category(
        id,
        sources.every((s) => s.seasoning),
      ),
      extra: false,
      key: JSON.stringify([id, unit, quantity === null]),
      signature: JSON.stringify(sources.map((s) => [s.recipeId, s.cooking, s.unit]).sort()),
    }
  })
  for (const item of d.shopping?.extras ?? []) {
    rows.push({
      key: item.id,
      signature: item.id,
      extra: true,
      ingredientId: item.id,
      name: item.name,
      unit: item.unit,
      group: '额外购买',
      quantity: null,
      available: null,
      deducted: null,
      gap: null,
      suggested: item.quantity,
      reason: '手动添加',
      sources: [],
      status: 'known',
      sourceRecipeIds: [],
      note: null,
    })
  }
  return rows.map((row) => {
    const mark = d.shopping?.marks.find((m) => m.key === row.key && m.signature === row.signature)
    return { ...row, checked: mark?.checked ?? false, planned: mark?.planned ?? null }
  })
}
export type ShoppingRow = ReturnType<typeof shoppingRows>[number]
export function reconcileShopping(d: Draft): Draft {
  if (!d.shopping) return d
  // Only this exact menu may stay cleared. Once inputs change, never revive the old marker.
  const shopping = { ...d.shopping }
  if (shopping.clearedSignature && shopping.clearedSignature !== shoppingInputSignature(d))
    delete shopping.clearedSignature
  const rows = shoppingRows({ ...d, shopping })
  return {
    ...d,
    shopping: {
      ...shopping,
      marks: shopping.marks.filter((m) =>
        rows.some((r) => r.key === m.key && r.signature === m.signature),
      ),
    },
  }
}
export function updateLine(
  d: Draft,
  row: ShoppingRow,
  patch: Partial<Pick<Mark, 'checked' | 'planned'>>,
): Draft {
  const { key, signature, checked, planned } = row
  if (
    patch.planned != null &&
    (!Number.isFinite(patch.planned) || patch.planned < 0 || !exactUnits.includes(row.unit))
  )
    throw Error('请填写有效的非负数量')
  const marks = (d.shopping?.marks ?? []).filter((m) => m.key !== key)
  const next = { key, signature, checked, planned, ...patch }
  if (next.planned !== planned) next.checked = false
  if (next.checked || next.planned !== null) marks.push(next)
  return { ...d, shopping: { ...d.shopping, marks, extras: d.shopping?.extras ?? [] } }
}
