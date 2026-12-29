import { requireWriter } from './writer.ts'
import { initialSpace, validateSpace, type Space } from '../domain/workspace.ts'
import { shoppingRows } from '../domain/shopping.ts'
import { uid } from '../domain/private-recipes.ts'
import {
  fields,
  ensure,
  stage,
  encode,
  uuid,
  same,
  validate,
  receipt,
  SyncError,
  type Pending,
  type Receipt,
  type Gateway,
  type Snapshot,
  type Command,
} from './commands.ts'

export type StoragePort = {
  get: (k: string) => string | undefined
  set: (k: string, v: string) => void
}
type Confirmed = { key: string; op: Command['op']; local: string; result: Receipt }
// Check the final intent per object. A later version from another device may be newer.
function reconcile(rows: Confirmed[], snapshot: Snapshot, localSpace: Space) {
  const likes = new Map<string, boolean>()
  const recipes = new Map<string, number | null>()
  const menus = new Map<string, Confirmed>()
  for (const row of rows) {
    const r = row.result
    if (row.op === 'favorite' && 'enabled' in r) likes.set(r.id, r.enabled)
    else if (row.op === 'archive') {
      recipes.set(r.id, null)
      likes.set(r.id, false)
    } else if (row.op === 'recipe' && 'version' in r) recipes.set(r.id, r.version)
    else menus.set(r.id, row)
  }
  for (const [id, enabled] of likes) ensure(snapshot.favorites.includes(id) === enabled, 'review')
  for (const [id, floor] of recipes) {
    const present = snapshot.recipes.find((r) => r.id === id)
    if (floor !== null && snapshot.versions[id] === floor)
      ensure(
        same(
          present,
          localSpace.recipes.find((r) => r.id === id),
        ),
        'review',
      )
    ensure(
      floor === null
        ? !present && !(id in snapshot.versions)
        : present && snapshot.versions[id] >= floor,
      'review',
    )
  }
  for (const [id, { local, result }] of menus) {
    if ('deleted' in result)
      ensure(
        !Object.values(snapshot.ids).includes(id) && !snapshot.drafts.some((d) => d.id === local),
        'review',
      )
    else {
      const draft = snapshot.drafts.find((d) => d.id === local)
      const intended = localSpace.drafts.find((d) => d.id === local)
      if (draft && 'version' in result && draft.version === result.version) {
        ensure(
          intended &&
            same({ ...intended, shopping: undefined }, { ...draft, shopping: undefined }) &&
            same(shoppingRows(intended), shoppingRows(draft)) &&
            intended.shopping?.clearedSignature === draft.shopping?.clearedSignature,
          'review',
        )
      }
      ensure(
        'version' in result &&
          draft &&
          snapshot.ids[local] === id &&
          draft.version >= result.version,
        'review',
      )
    }
  }
}
type State = {
  confirmed: Confirmed[]
  owner: string
  space: Space
  queue: Pending[]
  ids: Snapshot['ids']
  versions: Snapshot['versions']
  ready: boolean
  hold: string
  stamp: string
}
export type Status = {
  phase: string
  confirmed: number
  pending: number
  ready: boolean
  held: boolean
}
const clone = <T>(v: T): T => JSON.parse(encode(v))
function checkState(s: State, owner: string) {
  ensure(
    s.owner === owner &&
      s.space.ownerId === owner &&
      uuid(s.stamp) &&
      Array.isArray(s.queue) &&
      typeof s.ready === 'boolean' &&
      typeof s.hold === 'string',
    'storage',
  )
  validateSpace(s.space, owner)
  ensure(
    s.ids &&
      s.versions &&
      Object.entries(s.ids).every(([k, v]) => uuid(k) && uuid(v)) &&
      new Set(Object.values(s.ids)).size === Object.keys(s.ids).length &&
      Object.values(s.versions).every((v) => Number.isSafeInteger(v) && v > 0),
    'storage',
  )
  ensure(new Set(s.queue.map((j) => j.command.key)).size === s.queue.length, 'storage')
  ensure(Array.isArray(s.confirmed), 'storage')
  const keys = new Set(s.queue.map((j) => j.command.key))
  for (const item of s.confirmed) {
    const r = item.result
    ensure(
      Object.hasOwn(fields, item.op) &&
        uuid(item.key) &&
        !keys.has(item.key) &&
        typeof item.local === 'string' &&
        r &&
        typeof r.id === 'string' &&
        r.id.length > 0,
      'storage',
    )
    keys.add(item.key)
    ensure(
      item.op === 'favorite'
        ? 'enabled' in r && typeof r.enabled === 'boolean'
        : item.op === 'delete'
          ? 'deleted' in r && r.deleted === true
          : 'version' in r && Number.isSafeInteger(r.version) && r.version > 0,
      'storage',
    )
  }
  for (const job of s.queue) {
    ensure(job.owner === owner && uuid(job.command.key), 'storage')
    validate(owner, job.command)
    const q = job.command
    const needsId = 'id' in q && q.op !== 'archive' && q.op !== 'favorite'
    ensure(needsId ? job.local === q.id : !job.local, 'storage')
    if (job.wire)
      ensure(job.wire === encode(job.local ? { ...q, id: s.ids[job.local] } : q), 'storage')
  }
}
// A single per-account record commits the optimistic view and the outbox together.
export function openSync(
  owner: string,
  local: Space,
  io: StoragePort,
  api: Gateway,
  notify: (s: Space, status: Status) => void,
  canReplace: () => boolean = () => true,
) {
  ensure(uuid(owner) && local.ownerId === owner, 'auth')
  const key = `foodday:full:v020:sync.v2:${owner}`
  const saved = io.get(key)
  const prior = saved === undefined ? io.get(`foodday:v020:sync.v2:${owner}`) : undefined
  const oldQueue = saved === undefined && io.get(`foodday:v020:sync.v1:${owner}`) !== undefined
  const record = saved ?? prior
  const legacy =
    local.revision !== 0 ||
    local.drafts.length !== 1 ||
    local.drafts[0].items.length ||
    local.recipes.length ||
    local.favorites.length ||
    local.drafts[0].shopping
  let state: State =
    record !== undefined
      ? JSON.parse(record)
      : {
          owner,
          space: clone(local),
          queue: [],
          confirmed: [],
          ids: {},
          versions: {},
          ready: false,
          hold: legacy ? 'legacy_review_required' : '',
          stamp: uid(),
        }
  if (!Object.hasOwn(state, 'confirmed')) state.confirmed = []
  if (prior !== undefined || oldQueue) state.hold = 'legacy_review_required'
  checkState(state, owner)
  let last = saved,
    active = true,
    online = true,
    flight: Promise<void> | undefined,
    again = false
  const emit = (phase: string) => {
    if (active)
      notify(clone(state.space), {
        phase,
        confirmed: state.confirmed.length,
        pending: state.queue.length,
        ready: state.ready,
        held: !!state.hold,
      })
  }
  function guard() {
    requireWriter()
    ensure(active, 'auth')
    if (last === undefined && prior !== undefined)
      ensure(io.get(`foodday:v020:sync.v2:${owner}`) === prior, 'stale')
    ensure(io.get(key) === last, 'stale')
  }
  function save(next: State) {
    guard()
    next.stamp = uid()
    checkState(next, owner)
    const raw = encode(next)
    try {
      io.set(key, raw)
      ensure(io.get(key) === raw, 'storage')
    } catch {
      throw new SyncError('storage')
    }
    state = next
    last = raw
  }
  function edit(next: Space) {
    guard()
    ensure(
      state.ready &&
        !state.hold &&
        next.ownerId === owner &&
        state.space.revision === next.revision,
      'stale',
    )
    const s = clone(state),
      target = clone(next)
    validateSpace(target, owner)
    // A default local draft is materialised only when it receives a change.
    const before = clone(s.space)
    for (const d of s.space.drafts) {
      if (
        s.ids[d.id] ||
        s.queue.some((j) => j.command.op === 'create' && j.command.draft.id === d.id)
      )
        continue
      const updated = target.drafts.find((x) => x.id === d.id)
      if (updated && !same(updated, d)) {
        ensure(!d.items.length && !d.shopping, 'legacy_review_required')
        s.queue.push({ owner, command: { key: uid(), op: 'create', draft: { ...d, version: 1 } } })
      } else if (!updated) before.drafts = before.drafts.filter((x) => x.id !== d.id)
    }
    s.queue.push(...stage(before, target, s.versions))
    target.revision++
    s.space = target
    save(s)
    emit(online ? 'queued' : 'offline')
    void refresh()
  }
  function validateSnapshot(snapshot: Snapshot) {
    const { drafts, recipes, versions, ids, favorites } = snapshot
    ensure(
      new Set(favorites).size === favorites.length &&
        new Set(Object.values(ids)).size === drafts.length &&
        Object.keys(ids).length === drafts.length &&
        drafts.every(
          (d) =>
            d.ownerId === owner &&
            uuid(d.id) &&
            uuid(ids[d.id]) &&
            Number.isSafeInteger(d.version) &&
            d.version > 0,
        ) &&
        recipes.length === Object.keys(versions).length &&
        new Set(recipes.map((r) => r.id)).size === recipes.length &&
        recipes.every(
          (r) => r.ownerId === owner && Number.isSafeInteger(versions[r.id]) && versions[r.id] > 0,
        ),
      'incomplete',
    )
    const space = initialSpace(owner, 2, 1)
    validateSpace(
      { ...space, recipes, favorites, ...(drafts.length ? { drafts, current: drafts[0].id } : {}) },
      owner,
    )
  }
  function apply(snapshot: Snapshot) {
    const s = clone(state),
      old = s.space
    validateSnapshot(snapshot)
    if (!s.hold) {
      reconcile(s.confirmed, snapshot, old)
      for (const [local, id] of Object.entries(s.ids)) ensure(snapshot.ids[local] === id, 'review')
      for (const id of Object.keys(s.versions))
        ensure(Object.hasOwn(snapshot.versions, id), 'review')
    }
    // Missing account menus require an explicit review, except after our acknowledged delete.
    ensure(s.hold || snapshot.drafts.length || !Object.keys(s.ids).length, 'review')
    for (const d of snapshot.drafts) {
      const prior = old.drafts.find((x) => x.id === d.id)
      ensure(
        s.hold || !prior || (d.version >= prior.version && d.clientUuid === prior.clientUuid),
        'review',
      )
      ensure(uuid(snapshot.ids[d.id]), 'incomplete')
    }
    for (const [id, v] of Object.entries(snapshot.versions))
      ensure(s.hold || v >= (s.versions[id] ?? 0), 'incomplete')
    const current = old.drafts.find((x) => x.id === old.current)
    ensure(current, 'storage')
    const fallback =
      !s.ids[current.id] && !current.items.length && !current.shopping
        ? current
        : initialSpace(owner, current.people, current.appetiteFactor).drafts[0]
    const drafts = snapshot.drafts.length ? snapshot.drafts : [fallback]
    const next: Space = {
      ownerId: owner,
      revision: old.revision,
      current: drafts.some((d) => d.id === old.current) ? old.current : drafts[0].id,
      drafts,
      favorites: snapshot.favorites,
      recipes: snapshot.recipes,
    }
    validateSpace(next, owner)
    if (!same(old, next) || s.hold) next.revision++
    if (
      !same(old, next) ||
      s.confirmed.length ||
      !s.ready ||
      s.hold ||
      !same(s.ids, snapshot.ids) ||
      !same(s.versions, snapshot.versions)
    )
      save({
        ...s,
        space: next,
        ids: snapshot.ids,
        versions: snapshot.versions,
        ready: true,
        queue: [],
        confirmed: [],
        hold: '',
      })
    emit('synced')
  }
  async function drain() {
    try {
      guard()
      if (state.hold) {
        emit(state.hold)
        return
      }
      if (!online) {
        emit('offline')
        return
      }
      emit('syncing')
      while (state.queue.length) {
        guard()
        if (!online) {
          emit('offline')
          return
        }
        const s = clone(state),
          j = s.queue[0]
        if (!j.wire) {
          const cmd = j.local ? { ...j.command, id: s.ids[j.local] } : j.command
          validate(owner, cmd)
          j.wire = encode(cmd)
          save(s)
        }
        const request: Command = JSON.parse(j.wire)
        const response = receipt(request, await api.write(clone(request)))
        guard()
        const next = clone(state)
        ensure(next.queue[0].wire === j.wire, 'stale')
        if (request.op === 'create') next.ids[request.draft.id] = response.id
        if (request.op === 'delete' && j.local) delete next.ids[j.local]
        next.confirmed.push({
          key: request.key,
          op: request.op,
          local: request.op === 'create' ? request.draft.id : (j.local ?? ''),
          result: response,
        })
        next.queue.shift()
        save(next)
        emit('syncing')
      }
      const at = state.stamp,
        remote = await api.read()
      guard()
      if (at !== state.stamp) {
        again = true
        return
      }
      if (!canReplace()) {
        emit('editing')
        return
      }
      apply(remote)
    } catch (err) {
      if (!active) return
      const code = err instanceof SyncError ? err.message : 'retry'
      again = false
      if (['conflict', 'invalid', 'review', 'rejected', 'legacy_review_required'].includes(code)) {
        try {
          save({ ...state, hold: code })
        } catch {
          emit('storage')
          return
        }
      }
      emit(code)
    }
  }
  function refresh(): Promise<void> {
    if (!active) return Promise.resolve()
    if (flight) {
      again = true
      return flight
    }
    flight = Promise.resolve()
      .then(async () => {
        do {
          again = false
          await drain()
        } while (again && active && !state.hold)
      })
      .finally(() => {
        flight = undefined
      })
    return flight
  }
  async function preview(stamp: string) {
    guard()
    ensure(state.hold && stamp === state.stamp && online && !flight, 'stale')
    const snapshot = await api.read()
    guard()
    ensure(state.stamp === stamp && canReplace(), 'stale')
    validateSnapshot(snapshot)
    return snapshot
  }
  async function acceptCloud(stamp: string, reviewed: Snapshot) {
    guard()
    ensure(state.hold && stamp === state.stamp && online && !flight, 'stale')
    const remote = await api.read()
    guard()
    ensure(state.stamp === stamp && canReplace(), 'stale')
    ensure(reviewed && same(remote, reviewed), 'stale')
    validateSnapshot(remote)
    const backup = `${key}:review:${stamp}`
    const raw = encode(state)
    if (!io.get(backup)) io.set(backup, raw)
    ensure(io.get(backup) === raw, 'storage')
    io.set(`${key}:last-review`, stamp)
    ensure(io.get(`${key}:last-review`) === stamp, 'storage')
    apply(remote)
  }
  function readBackup() {
    guard()
    const id = io.get(`${key}:last-review`)
    if (!id) return null
    ensure(uuid(id), 'storage')
    const prior: State = JSON.parse(io.get(`${key}:review:${id}`) ?? 'null')
    ensure(prior?.stamp === id, 'storage')
    checkState(prior, owner)
    return { space: prior.space, pending: prior.queue.length, confirmed: prior.confirmed.length }
  }
  emit(state.hold || (state.queue.length ? 'queued' : 'local'))
  return {
    edit,
    refresh,
    preview,
    acceptCloud,
    readBackup,
    stamp: () => state.stamp,
    close() {
      active = false
      again = false
    },
    network(up: boolean) {
      online = up
      if (!up) emit('offline')
      else return refresh()
    },
  }
}
