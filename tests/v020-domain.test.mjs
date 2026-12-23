import test from 'node:test'
import assert from 'node:assert/strict'
import { access } from 'node:fs/promises'
import { publicRecipes } from '../src/data/recipes.ts'
import { ingredientCatalog } from '../src/data/ingredients.ts'
import { assertValidRecipeCatalog, copyRecipeToPrivate, filterRecipes, getRecipeByLegacyId, searchRecipes, validateRecipeCatalog } from '../src/domain/recipes.ts'
import { aggregateIngredientNeeds, convertQuantity, scaleRecipe, suggestPurchaseQuantity } from '../src/domain/ingredients.ts'
import { addRecipeToDraft, createMenuDraft, removeRecipeFromDraft, updateDraftPeople, updateDraftPortion } from '../src/domain/menu-types.ts'
import { explainNoRecommendationCandidates, filterRecommendationCandidates, recommendRecipes } from '../src/domain/recommendations.ts'

test('T05 recipe catalog has 50 stable records, legacy mapping, complete fields and legal local covers', async () => {
  assert.equal(publicRecipes.length, 50)
  assert.equal(new Set(publicRecipes.map((recipe) => recipe.id)).size, 50)
  assert.equal(new Set(publicRecipes.map((recipe) => recipe.name)).size, 50)
  assert.equal(new Set(publicRecipes.map((recipe) => recipe.legacyId)).size, 50)
  assert.equal(getRecipeByLegacyId(1)?.id, 'recipe-001')
  assert.equal(getRecipeByLegacyId(50)?.name, '菌菇炒虾仁')
  assert.equal(ingredientCatalog.length > 40, true)
  assert.deepEqual(validateRecipeCatalog(publicRecipes), [])
  assert.doesNotThrow(() => assertValidRecipeCatalog(publicRecipes))
  assert.equal(publicRecipes.every((recipe) => recipe.cover.status === 'local-original'), true)
  for (const recipe of publicRecipes) await access(recipe.cover.path)
  assert.equal(publicRecipes.every((recipe) => recipe.nutrition.status === 'missing' && recipe.nutrition.perServing.kcal === null), true)
})

test('T06 search supports recipe names, ingredients, aliases and tag intersection', () => {
  assert.deepEqual(searchRecipes(publicRecipes, '番茄').map((recipe) => recipe.legacyId), [16, 32, 40, 48])
  assert.equal(searchRecipes(publicRecipes, '西红柿').some((recipe) => recipe.name === '番茄炒蛋'), true)
  assert.equal(filterRecipes(publicRecipes, { tags: ['快手', '减脂'] }).every((recipe) => recipe.tags.includes('快手') && recipe.tags.includes('减脂')), true)
  assert.equal(filterRecipes(publicRecipes, { tags: ['快手', '减脂'] }).length > 0, true)
  assert.equal(filterRecipes(publicRecipes, { category: '汤', tags: ['快手', '减脂'] }).length, 1)
})

test('T07 copying a public recipe creates an owner-scoped independent recipe', () => {
  const source = publicRecipes[0]
  const copy = copyRecipeToPrivate(source, {
    id: 'private-user-a-001', ownerId: 'user-a', name: '我的可乐鸡翅', category: source.category, tags: ['家常', '我的版本'], baseServings: 4, minutes: 40, difficulty: 'medium', ingredients: source.ingredients, steps: [...source.steps, '出锅前确认中心熟透。'],
  })
  assert.equal(copy.scope, 'private')
  assert.equal(copy.ownerId, 'user-a')
  assert.equal(copy.sourceRecipeId, source.id)
  assert.equal(copy.cover.status, 'pending')
  assert.equal(copy.steps.length, source.steps.length + 1)
  assert.equal(source.steps.length, 3)
})

test('T08 menu draft prevents duplicates while allowing the same recipe in another draft', () => {
  const draft = createMenuDraft({ id: 'menu-1', clientUuid: 'client-1', ownerId: null, mealDate: '2026-12-22', mealType: 'dinner', people: 2 })
  const first = addRecipeToDraft(draft, 'recipe-001', '2026-12-22T09:00:00.000Z')
  assert.equal(first.added, true)
  const duplicate = addRecipeToDraft(first.draft, 'recipe-001', '2026-12-22T09:01:00.000Z')
  assert.equal(duplicate.added, false)
  assert.equal(duplicate.draft.items.length, 1)
  const otherDraft = createMenuDraft({ id: 'menu-2', clientUuid: 'client-2', ownerId: null, mealDate: '2026-12-23', mealType: 'lunch' })
  assert.equal(addRecipeToDraft(otherDraft, 'recipe-001').added, true)
  assert.equal(removeRecipeFromDraft(first.draft, 'recipe-001').items.length, 0)
})

test('T09/T10 people, appetite, portion and manual scaling are exact enough for cooking use', () => {
  const tomatoEgg = publicRecipes.find((recipe) => recipe.name === '番茄炒蛋')
  assert.ok(tomatoEgg)
  const scaled = scaleRecipe(tomatoEgg, 4, 1, 1)
  assert.equal(scaled.find((item) => item.ingredient.ingredientId === 'tomato')?.quantity, 700)
  assert.equal(scaled.find((item) => item.ingredient.ingredientId === 'egg')?.quantity, 6)
  const large = scaleRecipe(tomatoEgg, 4, 1.2, 1.25)
  assert.equal(large.find((item) => item.ingredient.ingredientId === 'tomato')?.quantity, 1050)
  const override = new Map([['tomato', { quantity: 500, unit: 'g' }]])
  assert.equal(scaleRecipe(tomatoEgg, 4, 1, 1, override).find((item) => item.ingredient.ingredientId === 'tomato')?.quantity, 500)
  const draft = addRecipeToDraft(createMenuDraft({ id: 'menu', clientUuid: 'client', ownerId: 'u', mealDate: '2026-12-22', mealType: 'dinner' }), tomatoEgg.id).draft
  assert.equal(updateDraftPeople(draft, 4).people, 4)
  assert.equal(updateDraftPortion(draft, tomatoEgg.id, 1.25).items[0].portionFactor, 1.25)
})

test('T11 unit conversion merges compatible units and preserves incompatible units', () => {
  const tomatoEgg = publicRecipes.find((recipe) => recipe.name === '番茄炒蛋')
  assert.ok(tomatoEgg)
  const scaled = scaleRecipe(tomatoEgg, 2)
  const extra = { ...scaled[0], quantity: 0.5, unit: 'kg' }
  scaled[0] = { ...scaled[0], quantity: 300, unit: 'g' }
  const merged = aggregateIngredientNeeds([scaled.find((item) => item.ingredient.ingredientId === 'tomato'), extra].filter(Boolean))
  const tomato = merged.find((item) => item.ingredientId === 'tomato')
  assert.equal(tomato?.quantity, 800)
  assert.equal(tomato?.unit, 'g')
  const incompatible = aggregateIngredientNeeds([
    { ...scaled[0], quantity: 300, unit: 'g' },
    { ...scaled[0], quantity: 100, unit: 'ml' },
  ])
  assert.equal(incompatible.every((item) => item.status === 'incompatible-unit'), true)
  assert.equal(suggestPurchaseQuantity(4, 3), 1)
  assert.equal(suggestPurchaseQuantity(4, 3, true), 4)
  assert.equal(suggestPurchaseQuantity(null, 3), null)
})

test('T12 recommendation applies hard filters, excludes selected recipes and reports empty results', () => {
  const candidates = filterRecommendationCandidates(publicRecipes, { tags: ['快手', '减脂'], excludeIds: new Set(['recipe-018']) })
  assert.equal(candidates.every((recipe) => recipe.tags.includes('快手') && recipe.tags.includes('减脂')), true)
  assert.equal(candidates.some((recipe) => recipe.id === 'recipe-018'), false)
  const picked = recommendRecipes(publicRecipes, { filters: { tags: ['快手', '减脂'], excludeIds: new Set() }, random: () => 0.25 }, 3)
  assert.equal(picked.length, 3)
  assert.equal(picked.every(({ recipe }) => recipe.tags.includes('快手') && recipe.tags.includes('减脂')), true)
  const none = { tags: ['不存在的标签'] }
  assert.equal(recommendRecipes(publicRecipes, { filters: none }).length, 0)
  assert.match(explainNoRecommendationCandidates(publicRecipes, { filters: none }), /没有同时满足全部标签/)
})

test('T13 local draft status stays separate and version changes are explicit', () => {
  const a = createMenuDraft({ id: 'a', clientUuid: 'a', ownerId: 'user-a', mealDate: '2026-12-22', mealType: 'dinner' })
  const b = createMenuDraft({ id: 'b', clientUuid: 'b', ownerId: 'user-a', mealDate: '2026-12-23', mealType: 'breakfast' })
  const nextA = addRecipeToDraft(a, 'recipe-001').draft
  assert.equal(nextA.items.length, 1)
  assert.equal(b.items.length, 0)
  assert.equal(nextA.version, 2)
})



test('T11 unit contract distinguishes standard spoons, unknown spoons and Chinese weight units', () => {
  assert.equal(convertQuantity(1, '大勺', 'ml'), 15)
  assert.equal(convertQuantity(1, '小勺', 'ml'), 5)
  assert.equal(convertQuantity(1, '斤', 'g'), 500)
  assert.equal(convertQuantity(1, '两', 'g'), 50)
  assert.equal(convertQuantity(1, '普通勺', 'ml'), null)
  assert.equal(convertQuantity(1, 'g', 'ml'), null)
})

test('T09 scaling boundaries reject invalid people, preserve unknown quantities and round predictably', () => {
  const recipe = publicRecipes[0]
  assert.equal(scaleRecipe(recipe, 1).length, recipe.ingredients.length)
  assert.equal(scaleRecipe(recipe, 99).every((item) => item.quantity === null || Number.isFinite(item.quantity)), true)
  assert.throws(() => scaleRecipe(recipe, 0), /1–99/)
  assert.throws(() => scaleRecipe(recipe, 100), /1–99/)
  const unknown = recipe.ingredients.find((item) => item.quantity === null)
  assert.ok(unknown)
  assert.equal(scaleRecipe(recipe, 4).find((item) => item.ingredient.ingredientId === unknown.ingredientId)?.status, 'unknown')
  const fractional = scaleRecipe(recipe, 3, 1.2, 1.25).find((item) => item.quantity !== null)
  assert.ok(fractional)
  assert.equal((String(fractional.quantity).split('.')[1]?.length ?? 0) <= 3, true)
})

test('T11 aggregation keeps cooking quantity and purchase suggestion separate', () => {
  const recipe = publicRecipes.find((item) => item.name === '番茄炒蛋')
  assert.ok(recipe)
  const needs = scaleRecipe(recipe, 3)
  const second = scaleRecipe(recipe, 1)
  const tomatoNeeds = [
    needs.find((item) => item.ingredient.ingredientId === 'tomato'),
    second.find((item) => item.ingredient.ingredientId === 'tomato'),
  ].filter(Boolean)
  const aggregate = aggregateIngredientNeeds(tomatoNeeds)
  assert.equal(aggregate[0]?.quantity, 700)
  assert.equal(suggestPurchaseQuantity(aggregate[0]?.quantity ?? null, 250), 450)
  assert.equal(suggestPurchaseQuantity(aggregate[0]?.quantity ?? null, 1000), 0)
})

