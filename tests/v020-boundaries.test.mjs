import test from 'node:test'
import assert from 'node:assert/strict'
import { publicRecipes } from '../src/data/recipes.ts'
import {
  aggregateIngredientNeeds,
  convertQuantity,
  scaleRecipe,
  purchasePlan,
  suggestPurchaseQuantity,
} from '../src/domain/ingredients.ts'
import {
  createMenuDraft,
  addRecipeToDraft,
  updateDraftOverride,
  updateDraftPeople,
} from '../src/domain/menu.ts'
const dish = publicRecipes[15]
const egg = scaleRecipe(dish, 1)[1]
test('T05 ingredients used in all 50 methods, realistic timing and key ingredients', () => {
  for (const recipe of publicRecipes) {
    const method = recipe.steps.join('')
    for (const item of recipe.ingredients) {
      assert.ok(
        [item.name, ...item.aliases].some((name) => method.includes(name)),
        `${recipe.name} 未提到 ${item.name}`,
      )
      assert.ok(item.quantity === null || item.quantity > 0)
    }
    assert.ok(!recipe.tags.includes('快手') || recipe.minutes <= 30)
    assert.ok(recipe.steps.length >= 3)
    assert.ok(Object.values(recipe.nutrition.perServing).every((value) => value === null))
  }
  assert.ok(publicRecipes[0].ingredients.some((i) => i.name === '可乐'))
  assert.ok(publicRecipes[4].ingredients.some((i) => i.name.includes('花生')))
  assert.equal(publicRecipes[43].ingredients[0].name, '大米')
  assert.equal(publicRecipes[44].category, '荤菜')
})
test('T09–11 precision, fractional counts, aggregate before rounding and inventory fixture', () => {
  assert.equal(egg.quantity, 1.5)
  assert.deepEqual(purchasePlan(egg.quantity, '个'), { cooking: 1.5, purchase: 2 })
  const more = scaleRecipe(publicRecipes[31], 1).find((n) => n.ingredient.ingredientId === 'egg')
  const [total] = aggregateIngredientNeeds([egg, more])
  assert.equal(total.sourceRecipeIds.length, 2)
  assert.deepEqual(purchasePlan(total.quantity, total.unit, 1), { cooking: 2.5, purchase: 2 })
  const fractional = { ...dish, baseServings: 3, ingredients: [{ ...egg.ingredient, quantity: 1 }] }
  const [third] = scaleRecipe(fractional, 1)
  assert.equal(aggregateIngredientNeeds(Array(300).fill(third))[0].quantity, 100)
  assert.equal(
    aggregateIngredientNeeds(Array(1000).fill({ ...egg, quantity: 0.0001 }))[0].quantity,
    0.1,
  )
  assert.equal(purchasePlan(0.1 + 0.2, 'kg').purchase, 0.3)
  assert.equal(scaleRecipe(dish, 99, 0.8, 0.75)[1].quantity, 89.1)
  assert.equal(scaleRecipe(dish, 1, 1.2, 1.25)[1].quantity, 2.25)
})
test('T11 no cross-count, unknown, spoon or density assumptions', () => {
  for (const unit of ['勺', '普通勺', '少许', '适量', 'g'])
    assert.equal(convertQuantity(1, unit, 'ml'), null)
  assert.equal(convertQuantity(1, '标准大勺', '标准小勺'), 3)
  assert.equal(convertQuantity(1, '千克', '克'), 1000)
  assert.equal(convertQuantity(1, '升', '毫升'), 1000)
  assert.equal(convertQuantity(1, '个', '片'), null)
  const list = aggregateIngredientNeeds([egg, { ...egg, unit: '片' }, { ...egg, quantity: null }])
  assert.deepEqual(
    list.map((n) => n.status),
    ['incompatible-unit', 'incompatible-unit', 'unknown'],
  )
  assert.deepEqual(purchasePlan(null, '个'), { cooking: null, purchase: null })
  assert.equal(purchasePlan(2, '普通勺').purchase, null)
  assert.equal(suggestPurchaseQuantity(3, null), null)
})
test('T10 retain or clear manual values explicitly when headcount changes', () => {
  const initial = addRecipeToDraft(
    createMenuDraft({
      id: 'd',
      ownerId: null,
      clientUuid: 'local',
      mealDate: '2026-12-22',
      mealType: 'dinner',
    }),
    dish.id,
  ).draft
  const draft = updateDraftOverride(initial, dish.id, 'egg', { quantity: 4, unit: '个' })
  assert.throws(() => updateDraftPeople(draft, 3), /保留或重置/)
  for (const [choice, amount] of [
    ['keep', 4],
    ['reset', 4.5],
  ]) {
    const changed = updateDraftPeople(draft, 3, choice)
    assert.equal(
      scaleRecipe(
        dish,
        changed.people,
        1,
        1,
        new Map(Object.entries(changed.items[0].overrides)),
      )[1].quantity,
      amount,
    )
  }
  assert.equal(draft.items[0].overrides.egg.quantity, 4)
  for (const value of [-1, NaN, Infinity, null, '']) {
    assert.throws(() => scaleRecipe(dish, value))
    assert.throws(() => scaleRecipe(dish, 2, value))
    assert.throws(() => scaleRecipe(dish, 2, 1, value))
    assert.throws(() =>
      updateDraftOverride(initial, dish.id, 'egg', { quantity: value, unit: '个' }),
    )
    assert.throws(() =>
      scaleRecipe(dish, 2, 1, 1, new Map([['egg', { quantity: value, unit: '个' }]])),
    )
  }
  assert.throws(() => suggestPurchaseQuantity(1, -1))
  assert.throws(() => convertQuantity(-1, 'g', 'kg'))
})
