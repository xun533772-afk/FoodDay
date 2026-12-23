import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { access } from 'node:fs/promises'
import { publicRecipes } from '../src/data/recipes.ts'
import { ingredientCatalog } from '../src/data/ingredients.ts'

const EXPECTED_SEED_VERSION = 'v0.2.0-seed-2'
const EXPECTED_SHA256 = 'e8447cc4bd43f75cfa26bce15a76711c8e950b99eee829aa9ab8bba57b90efa7'

function canonicalSeed() {
  return publicRecipes
    .map((recipe) => ({
      id: recipe.id,
      legacyId: recipe.legacyId,
      name: recipe.name,
      category: recipe.category,
      tags: [...recipe.tags].sort(),
      baseServings: recipe.baseServings,
      minutes: recipe.minutes,
      difficulty: recipe.difficulty,
      ingredients: recipe.ingredients.map((item) => ({
        ingredientId: item.ingredientId,
        quantity: item.quantity,
        unit: item.unit,
        scalingRule: item.scalingRule,
        isSeasoning: item.isSeasoning,
        note: item.note,
      })),
      steps: [...recipe.steps],
      seedVersion: recipe.seedVersion,
      cover: recipe.cover,
      nutrition: recipe.nutrition,
    }))
    .sort((a, b) => a.id.localeCompare(b.id))
}

test('G3 public seed is the single 50-recipe source with stable compatibility mapping', async () => {
  assert.equal(publicRecipes.length, 50)
  assert.deepEqual(publicRecipes.map((recipe) => recipe.legacyId), Array.from({ length: 50 }, (_, index) => index + 1))
  assert.equal(new Set(publicRecipes.map((recipe) => recipe.id)).size, 50)
  assert.equal(new Set(publicRecipes.map((recipe) => recipe.legacyId)).size, 50)
  assert.equal(new Set(publicRecipes.map((recipe) => recipe.seedVersion)).size, 1)
  assert.equal(publicRecipes[0].seedVersion, EXPECTED_SEED_VERSION)
  assert.equal(ingredientCatalog.length > 40, true)
  for (const recipe of publicRecipes) {
    assert.equal(recipe.scope, 'public')
    assert.equal(recipe.ownerId, null)
    assert.equal(recipe.sourceRecipeId, null)
    assert.equal(recipe.cover.license, 'original')
    if (recipe.cover.path) await access(recipe.cover.path)
  }
})

test('G3 public seed fingerprint is deterministic for controlled local sync', () => {
  const canonical = JSON.stringify(canonicalSeed())
  const digest = createHash('sha256').update(canonical).digest('hex')
  assert.equal(digest, EXPECTED_SHA256)
})

test('G3 migration keeps public recipes readable while client writes remain private-only', async () => {
  const migration = await (await import('node:fs/promises')).readFile(new URL('../migrations/002_v020_cloud_core.sql', import.meta.url), 'utf8')
  assert.match(migration, /create policy recipes_read[\s\S]*to anon, authenticated/)
  assert.match(migration, /create policy recipes_private_insert[\s\S]*scope='private'/)
  assert.match(migration, /create policy recipes_private_update[\s\S]*scope='private'/)
  assert.match(migration, /create policy recipes_private_delete[\s\S]*scope='private'/)
  assert.doesNotMatch(migration, /grant (?:insert|update|delete) on public\.recipes to anon/)
})

