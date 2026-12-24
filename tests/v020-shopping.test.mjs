import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getRecipe } from '../src/domain/recipes.ts'
import {
  formFor,
  buildPrivate,
  makeDraft,
  addDish,
  setOverride,
  applySettings,
  removeDish,
  removeDishes,
  setPortion,
} from '../src/domain/workspace.ts'
import {
  shoppingRows,
  shoppingInputSignature,
  reconcileShopping,
  updateLine,
  extraItem,
} from '../src/domain/shopping.ts'
import { recommendRecipes } from '../src/domain/recommendations.ts'
const first = getRecipe('recipe-016'),
  second = getRecipe('recipe-032')
const both = () => addDish(addDish(makeDraft(null, 1, 1), first), second)
const row = (d, id, stock) => shoppingRows(d, stock).find((r) => r.ingredientId === id)
test('F T11 两菜使用已存用量，先合并再取整，手动覆盖优先', () => {
  let d = both()
  assert.equal(row(d, 'tomato').quantity, 300)
  assert.equal(row(d, 'egg').quantity, 2.5)
  assert.equal(row(d, 'egg').suggested, 3)
  d = setOverride(d, second.id, 'egg', { quantity: 1.5, unit: '个' })
  assert.equal(row(d, 'egg').suggested, 3)
  d = setPortion(applySettings(d, { people: 2, appetiteFactor: 1.2 }, 'keep'), first.id, 1.25)
  assert.equal(row(d, 'egg').quantity, 6)
  assert.equal(row(d, 'egg').sources.length, 2)
})
test('F T11 西红柿与番茄跨单位合并，名称相似不合并，单位冲突分列', () => {
  let d = setOverride(
    setOverride(both(), first.id, 'tomato', { quantity: 0.5, unit: 'kg' }),
    second.id,
    'tomato',
    { quantity: 300, unit: 'g' },
  )
  d.items[0].snapshot.ingredients[0].name = '西红柿'
  assert.equal(row(d, 'tomato').quantity, 800)
  for (const [a, b] of [
    ['rice', 'rice_grain'],
    ['scallion', 'leek'],
  ]) {
    const copy = structuredClone(d)
    for (const [i, id] of [a, b].entries()) {
      copy.items[i].amounts[0].ingredientId = id
      Object.assign(copy.items[i].snapshot.ingredients[0], { ingredientId: id, name: id })
    }
    assert.ok(row(copy, a) && row(copy, b))
  }
  d = setOverride(d, first.id, 'tomato', { quantity: 1, unit: '标准大勺' })
  const rows = shoppingRows(d).filter((i) => i.ingredientId === 'tomato')
  assert.deepEqual(
    rows.map((i) => i.quantity),
    [15, 300],
  )
  assert.ok(rows.every((i) => i.status === 'incompatible-unit'))
})
test('F 库存测试夹具仅按兼容单位抵扣，不足、相等、超量、未连接、缺失、单位冲突和未知', () => {
  const d = both()
  for (const [quantity, deducted, gap, suggested] of [
    [1, 1, 1.5, 2],
    [2.5, 2.5, 0, 0],
    [4, 2.5, 0, 0],
    [0, 0, 2.5, 3],
    [null, null, null, null],
  ]) {
    const r = row(d, 'egg', { egg: { quantity, unit: '个' } })
    assert.deepEqual([r.deducted, r.gap, r.suggested], [deducted, gap, suggested])
  }
  assert.equal(row(d, 'tomato', { tomato: { quantity: 0.2, unit: 'kg' } }).gap, 100)
  assert.equal(row(d, 'egg', {}).gap, null)
  assert.equal(row(d, 'egg', { egg: { quantity: 1, unit: 'g' } }).gap, null)
  assert.equal(row(d, 'egg').deducted, null)
  d.items[0].amounts[1] = { ingredientId: 'egg', cooking: null, unit: '少许' }
  assert.equal(row(d, 'egg', { egg: { quantity: 3, unit: '个' } }).suggested, null)
})
test('F 快照独立，勾选与调整按来源失效，恢复旧需求不复活，清空后无记录', () => {
  let d = both()
  const egg = row(d, 'egg')
  d = updateLine(d, egg, { planned: 4 })
  d = updateLine(d, row(d, 'egg'), { checked: true })
  d = reconcileShopping(setOverride(d, first.id, 'tomato', { quantity: 300, unit: 'g' }))
  assert.equal(row(d, 'egg').checked, true)
  assert.equal(row(d, 'egg').planned, 4)
  assert.equal(row(both(), 'egg').checked, false)
  d = reconcileShopping(removeDish(d, first.id))
  assert.equal(row(addDish(d, first), 'egg').checked, false)
  assert.equal(row(d, 'egg').planned, null)
  const extrasDraft = {
    ...reconcileShopping(removeDish(d, second.id)),
    shopping: { marks: [], extras: [extraItem('香蕉', 2, '根')] },
  }
  assert.equal(shoppingRows(extrasDraft)[0].name, '香蕉')
  assert.equal(reconcileShopping(removeDish(extrasDraft, second.id)).shopping.extras.length, 1)
  assert.throws(() => extraItem(' ', 1, 'g'))
  assert.throws(() => extraItem('水果', -1, '个'))
})
test('F T12 硬筛选后换一换，单候选兜底，测试夹具权重不绕过筛选', () => {
  const recipes = [first, second],
    random = () => 0
  assert.equal(recommendRecipes(recipes, { random, previousId: first.id })[0].recipe.id, second.id)
  assert.equal(
    recommendRecipes(recipes, {
      random,
      previousId: first.id,
      filters: { excludeIds: new Set([second.id]) },
    })[0].recipe.id,
    first.id,
  )
  assert.equal(
    recommendRecipes(recipes, {
      filters: { category: first.category, maxMinutes: 1 },
      inventoryMatchIds: new Set([first.id]),
    }).length,
    0,
  )
  const baseline = recommendRecipes([first])[0].score
  assert.ok(
    recommendRecipes([first], {
      inventoryMatchIds: new Set([first.id]),
      expiringIngredientIds: new Set(['egg']),
    })[0].score > baseline,
  )
  assert.ok(recommendRecipes([first], { recentRecipeIds: new Set([first.id]) })[0].score < baseline)
  assert.equal(new Set(recommendRecipes(recipes, { random }, 2).map((r) => r.recipe.id)).size, 2)
})
test('F 清单保留额外购买且清空前需确认契约', () => {
  const d = {
    ...makeDraft(null, 1, 1),
    shopping: { marks: [], extras: [extraItem('香蕉', 2, '根')] },
  }
  assert.equal(shoppingRows(d).length, 1)
  assert.equal(reconcileShopping(d).shopping.extras.length, 1)
  const one = addDish(makeDraft(null, 1, 1), first)
  const cleared = {
    ...one,
    shopping: { marks: [], extras: [], clearedSignature: shoppingInputSignature(one) },
  }
  assert.equal(shoppingRows(cleared).length, 0)
  assert.ok(shoppingRows(setPortion(cleared, first.id, 1.25)).length > 0)
})
test('F 私人菜谱录入别名与公共快照合并，改动模板不回写，调整计划取消勾选', () => {
  const form = formFor(first)
  form.ingredients[0].name = '西红柿'
  const recipe = buildPrivate('fixture-a', form, first)
  let d = addDish(addDish(makeDraft('fixture-a', 2, 1), recipe), second)
  recipe.ingredients[0].quantity = 10
  assert.equal(row(d, 'tomato').quantity, 600)
  assert.equal(row(d, 'tomato').sources.length, 2)
  d = updateLine(d, row(d, 'egg'), { checked: true })
  d = updateLine(d, row(d, 'egg'), { planned: 6 })
  assert.equal(row(d, 'egg').checked, false)
  assert.equal(row(d, 'egg').quantity, 5)
  assert.throws(() => updateLine(d, row(d, 'egg'), { planned: -1 }))
})

test('OPT-001 一次移除两道，仅递增一次版本，保留其余快照、份量和覆盖', () => {
  const third = getRecipe('recipe-001')
  const d = addDish(
    setOverride(setPortion(both(), first.id, 1.25), first.id, 'egg', { quantity: 2.5, unit: '个' }),
    third,
  )
  const before = structuredClone(d)
  const next = removeDishes(d, [third.id, second.id])
  assert.deepEqual(next, { ...before, version: d.version + 1, items: [before.items[0]] })
  assert.deepEqual(d, before)
})
test('OPT-001 空选择、重复或部分过期的选择不允许部分删除', () => {
  const d = both(),
    before = structuredClone(d)
  for (const ids of [[], [first.id, first.id], [first.id, 'missing']]) {
    assert.throws(() => removeDishes(d, ids))
    assert.deepEqual(d, before)
  }
})
test('OPT-001 全选移除与移除末菜均保留原菜单、手加项和有效核对状态', () => {
  const extra = extraItem('测试纸袋', 1, '个')
  let d = { ...both(), name: '原菜单', shopping: { extras: [extra], marks: [] } }
  d = updateLine(d, row(d, extra.id), { planned: 3, checked: false })
  d = updateLine(d, row(d, extra.id), { checked: true })
  const next = reconcileShopping(removeDishes(d, [first.id, second.id]))
  assert.deepEqual(next, { ...d, items: [], version: d.version + 1 })
  assert.equal(shoppingRows(next).length, 1)
  assert.equal(row(next, extra.id).planned, 3)
  assert.equal(row(next, extra.id).checked, true)
  assert.deepEqual(
    reconcileShopping(removeDish(removeDish(d, first.id), second.id)).shopping,
    next.shopping,
  )
})
test('OPT-001 移除后合并、取整和模拟抵扣重算，重置变动行且不修改库存', () => {
  const stock = { egg: { quantity: 1, unit: '个' } }
  let d = both()
  d = updateLine(d, row(d, 'egg'), { planned: 4 })
  d = updateLine(d, row(d, 'egg'), { checked: true })
  const next = reconcileShopping(removeDishes(d, [second.id]))
  const egg = row(next, 'egg', stock)
  assert.deepEqual([egg.quantity, egg.deducted, egg.gap, egg.suggested], [1.5, 1, 0.5, 1])
  assert.deepEqual([egg.planned, egg.checked], [null, false])
  assert.equal(row(next, 'tomato').quantity, 175)
  assert.equal(row(next, 'egg').suggested, 2)
  assert.deepEqual(stock, { egg: { quantity: 1, unit: '个' } })
})
test('OPT-001 C1 仅勾选或修改额外项不得恢复已清空的自动需求', () => {
  const one = addDish(makeDraft(null, 1, 1), first)
  const extra = extraItem('纸袋', 1, '个')
  let d = {
    ...one,
    shopping: { extras: [extra], marks: [], clearedSignature: shoppingInputSignature(one) },
  }
  for (const patch of [{ checked: true }, { planned: 2 }, { checked: true }]) {
    d = JSON.parse(JSON.stringify(reconcileShopping(updateLine(d, row(d, extra.id), patch))))
    assert.deepEqual(
      shoppingRows(d).map((r) => r.key),
      [extra.id],
    )
  }
})
test('OPT-001 C2 加菜再移除或用量改回原值时不复活旧清空标记', () => {
  const one = addDish(makeDraft(null, 1, 1), first)
  const d = {
    ...one,
    shopping: { extras: [], marks: [], clearedSignature: shoppingInputSignature(one) },
  }
  assert.equal(shoppingRows(reconcileShopping({ ...d, name: '仅改名' })).length, 0)
  const two = reconcileShopping(addDish(d, second))
  assert.equal(row(reconcileShopping(removeDish(two, second.id)), 'egg').quantity, 1.5)
  const big = reconcileShopping(setPortion(d, first.id, 1.25))
  assert.equal(row(reconcileShopping(setPortion(big, first.id, 1)), 'egg').quantity, 1.5)
})
