import test from 'node:test'
import assert from 'node:assert/strict'
import { publicRecipes } from '../src/data/recipes.ts'
import { previewFavoriteTransfer, toggleFavorite, transferFavorites } from '../src/domain/favorites.ts'
import { migrateLegacyMenu, migrateLegacyPickedIds } from '../src/domain/compatibility.ts'

test('guest favorites are device-local and login transfer requires explicit choice', () => {
  const empty = new Set()
  const local = toggleFavorite(empty, 'recipe-001')
  const account = new Set(['recipe-002'])
  const preview = previewFavoriteTransfer(local, account)
  assert.deepEqual(preview.localOnly, ['recipe-001'])
  assert.deepEqual(preview.accountOnly, ['recipe-002'])
  assert.equal(preview.requiresConfirmation, true)
  assert.deepEqual([...transferFavorites(local, account, 'keep-local')], ['recipe-001'])
  assert.deepEqual([...transferFavorites(local, account, 'keep-account')], ['recipe-002'])
  assert.deepEqual([...transferFavorites(local, account, 'merge')].sort(), ['recipe-001', 'recipe-002'])
})

test('legacy numeric menu ids migrate to stable recipe ids without losing unknown ids silently', () => {
  const result = migrateLegacyPickedIds([1, 3, 3, 50, 999])
  assert.deepEqual(result.recipeIds, ['recipe-001', 'recipe-003', 'recipe-050'])
  assert.deepEqual(result.unknownLegacyIds, [999])
  const migrated = migrateLegacyMenu({ legacyIds: [1, 3, 3], id: 'menu-migrated', clientUuid: 'client-migrated', ownerId: null, mealDate: '2026-12-22', mealType: 'dinner' })
  assert.deepEqual(migrated.draft.items.map((item) => item.recipeId), ['recipe-001', 'recipe-003'])
  assert.equal(migrated.draft.items.every((item) => item.addedAt === 'legacy-v0.1.0'), true)
  assert.equal(publicRecipes.length, 50)
})
