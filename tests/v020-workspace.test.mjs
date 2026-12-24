import test from 'node:test'
import assert from 'node:assert/strict'
import { publicRecipes } from '../src/data/recipes.ts'
import {
  buildPrivate,
  formFor,
  saveTemplate,
  dropTemplate,
  initialSpace,
  addDish,
  removeDishes,
  applySettings,
  setOverride,
  validateSpace,
  restoreLegacy,
  transfer,
} from '../src/domain/workspace.ts'
const original = publicRecipes[15]
const form = formFor(original)
const base = initialSpace('A', 2, 1)
const copy = () => buildPrivate('A', form, original)
test('E 私人菜谱来源、稳定 ID、顺序及跨账号保护', () => {
  const a = copy(),
    b = copy()
  assert.notEqual(a.id, b.id)
  assert.equal(a.sourceRecipeId, original.id)
  const edited = buildPrivate(
    'A',
    { ...form, name: '家里的味道', ingredients: [...form.ingredients].reverse() },
    a,
  )
  assert.equal(edited.id, a.id)
  assert.equal(edited.sourceRecipeId, original.id)
  assert.equal(edited.ingredients[0].name, '盐')
  assert.equal(original.name, '番茄炒蛋')
  assert.throws(() => buildPrivate('B', form, a))
  assert.throws(() => buildPrivate('', form, original))
  assert.throws(() => saveTemplate(initialSpace('B', 2, 1), a))
  assert.throws(() => saveTemplate(base, original))
  assert.throws(() => dropTemplate(base, original.id))
  assert.throws(() => validateSpace(saveTemplate(base, a), 'B'))
  assert.throws(() => addDish(initialSpace('B', 2, 1).drafts[0], a))
})
test('E 输入校验、别名、未知用量与日期', () => {
  for (const invalid of [
    { name: ' ' },
    { steps: [' '] },
    { ingredients: [] },
    { minutes: '0' },
    { servings: '100' },
    { ingredients: [form.ingredients[0], { ...form.ingredients[0], name: '西红柿' }] },
  ])
    assert.throws(() => buildPrivate('A', { ...form, ...invalid }))
  const item = form.ingredients[0]
  for (const amount of ['', '-1', 'NaN', '0'])
    assert.throws(() => buildPrivate('A', { ...form, ingredients: [{ ...item, amount }] }))
  assert.equal(
    buildPrivate('A', { ...form, ingredients: [{ ...item, unit: '少许', amount: '' }] })
      .ingredients[0].quantity,
    null,
  )
  for (const changes of [
    { mealDate: '2026-02-29' },
    { mealType: 'noon' },
    { name: ' ' },
    { people: 0 },
    { appetiteFactor: -1 },
  ])
    assert.throws(() => applySettings(base.drafts[0], changes))
})
test('E 菜谱修改与删除均保留草稿，覆盖只影响所在草稿', () => {
  const r = copy(),
    d = addDish(base.drafts[0], r)
  assert.equal(addDish(d, r).items.length, 1)
  const other = addDish(initialSpace('A', 2, 1).drafts[0], r)
  const manual = setOverride(d, r.id, 'egg', { quantity: 1.5, unit: '个' })
  assert.throws(() => applySettings(manual, { people: 4 }))
  assert.throws(() => setOverride(d, r.id, 'not-present', { quantity: 1, unit: '克' }))
  const egg = (m) => m.items[0].amounts.find((i) => i.ingredientId === 'egg')
  assert.equal(egg(applySettings(manual, { people: 4 }, 'keep')).purchase, 2)
  assert.equal(egg(applySettings(manual, { people: 4 }, 'reset')).cooking, 6)
  assert.equal(egg(other).cooking, 3)
  const space = saveTemplate({ ...base, drafts: [manual, other], favorites: [r.id] }, r)
  const revised = saveTemplate(space, buildPrivate('A', { ...form, name: '新名字' }, r))
  const deleted = dropTemplate(revised, r.id)
  assert.equal(deleted.drafts[0].items[0].snapshot.name, r.name)
  assert.equal(deleted.favorites.length, 0)
  assert.equal(deleted.recipes.length, 0)
  validateSpace(deleted, 'A')
})
test('E 收藏转移显式选择，游客不可带入私人条目', () => {
  const a = { ...base, favorites: [original.id] }
  const local = ['recipe-001']
  assert.deepEqual(transfer(a, local, 'keep-local').favorites, local)
  assert.deepEqual(transfer(a, local, 'keep-account').favorites, a.favorites)
  assert.equal(transfer(a, local, 'merge').favorites.length, 2)
  assert.throws(() => transfer(a, ['private-x'], 'merge'))
  assert.throws(() => transfer(a, local, undefined))
  assert.equal(a.favorites.length, 1)
})
test('E 旧版不同人数的菜品迁移后保持用量', () => {
  const d = restoreLegacy(
    base,
    [
      { id: 'recipe-001', people: 2, appetite: 1, portion: 1 },
      { id: original.id, people: 1, appetite: 1, portion: 1 },
    ],
    [],
  ).drafts[0]
  assert.equal(d.items[1].amounts[1].cooking, 1.5)
  assert.equal(applySettings(d, { people: 4 }).items[1].amounts[1].cooking, 6)
})

test('OPT-001 模拟本机持久化：仅写一次，重读保留结果、独立菜单及旧页冲突保护', async (t) => {
  const { localWorkspace } = await import('../src/services/workspace.ts')
  const records = new Map()
  let writes = 0
  const prior = globalThis.uni
  t.after(() => {
    if (prior === undefined) delete globalThis.uni
    else globalThis.uni = prior
  })
  globalThis.uni = {
    getStorageSync: (k) => structuredClone(records.get(k)),
    setStorageSync: (k, v) => {
      writes++
      records.set(k, structuredClone(v))
    },
  }
  const repo = localWorkspace('A', true)
  const other = initialSpace('A', 2, 1).drafts[0]
  const d = addDish(addDish(base.drafts[0], original), publicRecipes[0])
  const old = repo.save({ ...base, drafts: [d, other] })
  const fresh = repo.load(2, 1).data
  const saved = repo.save({
    ...fresh,
    drafts: [removeDishes(fresh.drafts[0], [original.id]), other],
  })
  assert.equal(saved.revision, old.revision + 1)
  assert.throws(
    () => repo.save({ ...old, drafts: [removeDishes(d, [publicRecipes[0].id]), other] }),
    /其他窗口/,
  )
  assert.equal(writes, 2)
  assert.deepEqual(repo.load(2, 1).data, saved)
  assert.deepEqual(saved.drafts[1], other)
  assert.equal(saved.drafts[0].items[0].recipeId, publicRecipes[0].id)
  assert.equal(localWorkspace('B', true).load(2, 1).data.revision, 0)
})
