import assert from 'node:assert/strict'
import { beforeEach, mock, test } from 'node:test'
import { createPinia, setActivePinia } from 'pinia'
import { shoppingRows, updateLine } from '../src/domain/shopping.ts'
import { buildPrivate, formFor, makeDraft } from '../src/domain/workspace.ts'

mock.module('../src/services/supabase.ts', {
  exports: { supabase: null, backendReady: true, pagesDemo: false,
    emailCallback: () => undefined, scopedClient: () => { throw Error('offline only') } },
})
const { useFooddayStore } = await import('../src/stores.ts')
const { recipeStoreFor } = await import('../src/recipe-store.ts')
const empty = () => ({ drafts: [], ids: {}, recipes: [], versions: {}, favorites: [] })
const flush = () => new Promise(resolve => setImmediate(resolve))
let app, book, memory, read
const fixture = recipeStoreFor(id => ({
  read: () => read(id),
  write: async () => { throw Error('offline') },
}))
function mount() {
  setActivePinia(createPinia())
  app = useFooddayStore()
  book = fixture()
}
beforeEach(t => {
  memory = new Map()
  globalThis.uni = {
    getStorageSync: k => structuredClone(memory.get(k)),
    setStorageSync: (k, v) => memory.set(k, structuredClone(v)),
    pageScrollTo() {},
  }
  read = async () => empty()
  mount()
  t.after(() => book.shutdown())
})

test('A → guest → B clears private UI, even on a late A refresh, and keeps the outbox', async () => {
  const a = crypto.randomUUID(), b = crypto.randomUUID()
  const dish = book.catalog[0]
  book.changeMenu(dish.id)
  const privateDish = buildPrivate(a, { ...formFor(dish), name: '仅 A 可见的菜' }, dish)
  read = async () => ({
    ...empty(), recipes: [privateDish], favorites: [privateDish.id], versions: { [privateDish.id]: 1 },
  })
  app.session = { user: { id: a } }
  await flush()
  assert.equal(book.status.ready, true)
  assert.equal(book.sourceFor(privateDish.id).name, privateDish.name)
  const wait = Promise.withResolvers()
  read = () => wait.promise
  const refresh = book.refresh()
  book.changeMenu(book.catalog[1].id)
  assert.ok(book.status.pending > 0)
  book.query = '仅 A'
  book.startEdit()
  book.people = '9'
  const oldAction = mock.fn()
  book.ask('A', 'A', [{ label: 'A', run: oldAction }])
  const previous = book.dialog.actions[0]
  const saved = new Map(memory)
  app.session = null
  assert.equal(book.dialog, null)
  assert.equal(book.editor, null)
  assert.equal(book.query, '')
  assert.equal(book.sourceFor(privateDish.id), undefined)
  assert.deepEqual(book.favoriteIds, [])
  assert.equal(book.people, '2')
  assert.deepEqual(book.picked, [dish.id])
  read = async () => empty()
  app.session = { user: { id: b } }
  await flush()
  const draft = makeDraft(a, 3, 1, 'A')
  wait.resolve({ ...empty(), drafts: [draft], ids: { [draft.id]: crypto.randomUUID() } })
  await refresh
  previous.run()
  assert.equal(oldAction.mock.callCount(), 0)
  assert.equal(book.owner, b)
  assert.equal(book.current.ownerId, b)
  assert.equal(book.sourceFor(privateDish.id), undefined)
  assert.equal(shoppingRows(book.current).length, 0)
  assert.equal(book.menu.length, 0)
  for (const [key, value] of saved) assert.deepEqual(memory.get(key), value)
  app.session = { user: { id: a } }
  assert.ok(book.status.pending > 0)
  assert.deepEqual(book.picked, [book.catalog[1].id])
})

test('guest menu and shopping survive refresh, storage failure preserves valid content', () => {
  const dish = book.catalog[0]
  book.changeMenu(dish.id)
  const row = shoppingRows(book.current)[0]
  assert.ok(book.saveDraft(updateLine(book.current, row, { checked: true })))
  book.shutdown()
  mount()
  assert.deepEqual(book.picked, [dish.id])
  assert.ok(shoppingRows(book.current)[0].checked)
  globalThis.uni.setStorageSync = () => { throw Error('quota') }
  assert.equal(book.saveDraft(updateLine(book.current, row, { checked: false })), false)
  assert.ok(shoppingRows(book.current)[0].checked)
  assert.match(book.message, /失败/)
})

test('first read failure is distinguishable from empty data and retry recovers', async () => {
  read = async () => { throw Error('timeout') }
  app.session = { user: { id: crypto.randomUUID() } }
  await flush()
  assert.equal(book.status.ready, false)
  assert.match(book.syncText, /读取失败/)
  book.changeMenu(book.catalog[0].id)
  assert.equal(book.menu.length, 0)
  read = async () => empty()
  await book.refresh()
  assert.equal(book.status.ready, true)
  assert.equal(book.menu.length, 0)
})

test('double tap on add cannot immediately remove the same dish', () => {
  const id = book.catalog[0].id
  book.changeMenu(id)
  book.changeMenu(id)
  assert.deepEqual(book.picked, [id])
  assert.equal(book.space.revision, 1)
})

test('another dish remains actionable, later removal is intentional', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const [first, second] = book.catalog
  book.changeMenu(first.id)
  book.changeMenu(second.id)
  assert.equal(book.menu.length, 2)
  t.mock.timers.tick(600)
  book.changeMenu(first.id)
  assert.deepEqual(book.picked, [second.id])
})

test('initial loading, offline edits, and failed replay keep the same pending operation', async () => {
  const wait = Promise.withResolvers()
  read = () => wait.promise
  app.session = { user: { id: crypto.randomUUID() } }
  await flush()
  assert.equal(book.awaitingWorkspace, true)
  assert.match(book.syncText, /读取/)
  wait.resolve(empty())
  await flush()
  assert.equal(book.awaitingWorkspace, false)
  await book.network(false)
  const draft = { ...book.blankDraft(), name: '周末' }
  assert.equal(book.createDraft(draft), true)
  assert.equal(book.createDraft(draft), false)
  assert.equal(book.status.pending, 1)
  assert.match(book.syncText, /待同步/)
  await book.network(true)
  assert.equal(book.current.name, '周末')
  assert.equal(book.status.pending, 1)
  assert.match(book.syncText, /重试/)
})
