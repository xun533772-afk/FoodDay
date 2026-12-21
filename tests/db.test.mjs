import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { Gateway } from '../prototype/gateway.ts'

const sql = (path) => readFile(new URL(`../prototype/${path}.sql`, import.meta.url), 'utf8')
const g = new Gateway(
  async (code) => `fixture:${code}`,
  async () => {
    throw Error('disabled')
  },
)
const as = (db, access, stmt, gateway = g) =>
  db.transaction(async (tx) => {
    await tx.exec('set local role authenticated')
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [gateway.verify(access)])
    return (await tx.query(stmt)).rows
  })
test('PGlite: signed session → RLS, atomic rollback, additive migration and snapshot restore', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const a = (await g.login('a')).access,
    b = (await g.login('b')).access
  await db.exec(await sql('fixture'))
  const insert = 'select public.p0_write(false)'
  const select = 'select owner_id from public.p0_probe'
  for (const token of [a, b]) await as(db, token, insert)
  const isolate = async (instance) => {
    for (const [token, other] of [
      [a, b],
      [b, a],
    ]) {
      assert.deepEqual(await as(instance, token, select), [{ owner_id: g.verify(token) }])
      await assert.rejects(
        as(instance, token, `insert into public.p0_probe(owner_id) values ('${g.verify(other)}')`),
        /row-level security/,
      )
      await assert.rejects(
        as(instance, token, `update public.p0_probe set owner_id='${g.verify(other)}'`),
        /row-level security/,
      )
      assert.deepEqual(
        await as(
          instance,
          token,
          `delete from public.p0_probe where owner_id='${g.verify(other)}' returning *`,
        ),
        [],
      )
    }
  }
  await isolate(db)
  await assert.rejects(as(db, a, 'select public.p0_write(true)'), /rollback probe/)
  await assert.rejects(
    db.transaction(async (tx) => {
      await tx.exec('set local role anon')
      await tx.exec(select)
    }),
    /permission denied/,
  )
  await db.exec(await sql('add-column'))
  await isolate(db)
  const snapshotDir = await mkdtemp(join(tmpdir(), 'foodday-p0-restore-'))
  t.after(() => rm(snapshotDir, { recursive: true, force: true }))
  const snapshotPath = join(snapshotDir, 'fixture.snapshot')
  const exported = await db.dumpDataDir()
  await writeFile(snapshotPath, Buffer.from(await exported.arrayBuffer()))
  const snapshot = await readFile(snapshotPath)
  assert.ok(snapshot.length > 0)
  const restored = new PGlite({ loadDataDir: new File([snapshot], 'foodday-p0.snapshot') })
  t.after(() => restored.close())
  await isolate(restored)
  assert.equal(
    (await restored.query('select count(*)::int as n from public.p0_probe where revision=1'))
      .rows[0].n,
    2,
  )
  g.revoke(a)
  await assert.rejects(as(restored, a, select), /denied/)
})

test('PGlite: binding preserves email-owned rows across refresh and isolates another account', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(await sql('fixture'))
  const owner = randomUUID()
  const other = randomUUID()
  const gateway = new Gateway(
    async (code) => `fixture:${code}`,
    async (proof) => {
      if (proof === 'email-a') return owner
      if (proof === 'email-b') return other
      throw Error('denied')
    },
  )
  // Fixture setup only. The read path below must derive its owner from a signed session.
  const seeded = await db.query(
    'insert into public.p0_probe(owner_id) values ($1),($2) returning id, owner_id',
    [owner, other],
  )
  const read = (access) => as(db, access, 'select id, owner_id from public.p0_probe', gateway)
  for (const [wx, proof] of [
    ['wx-a', 'email-a'],
    ['wx-b', 'email-b'],
  ]) {
    await gateway.bind(wx, proof, true)
  }
  const a = await gateway.login('wx-a')
  const b = await gateway.login('wx-b')
  const rowsFor = (id) => seeded.rows.filter((row) => row.owner_id === id)
  assert.deepEqual(await read(a.access), rowsFor(owner))
  assert.deepEqual(await read(b.access), rowsFor(other))
  await assert.rejects(gateway.bind('wx-a', 'email-b', true), /conflict/)
  const next = gateway.refresh(a.refresh)
  await assert.rejects(read(a.access), /denied/)
  assert.deepEqual(await read(next.access), rowsFor(owner))
  gateway.revoke(next.access)
  await assert.rejects(read(next.access), /denied/)
  assert.deepEqual(await read(b.access), rowsFor(other))
  assert.deepEqual(await read((await gateway.login('wx-a')).access), rowsFor(owner))
})
