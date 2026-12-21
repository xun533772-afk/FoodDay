import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

test('cloud RLS review SQL: PGlite syntax, ownership isolation and rollback semantics', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const fixture = await readFile(new URL('../prototype/fixture.sql', import.meta.url), 'utf8')
  const sql = await readFile(
    new URL('../prototype/cloud-probe-review.sql', import.meta.url),
    'utf8',
  )
  await db.exec(fixture)
  await db.exec(sql)
  const a = '11111111-1111-4111-8111-111111111111'
  const b = '22222222-2222-4222-8222-222222222222'
  const runId = '33333333-3333-4333-8333-333333333333'
  const as = (id, statement, values = []) =>
    db.transaction(async (tx) => {
      await tx.exec('set local role authenticated')
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [id])
      return tx.query(statement, values)
    })
  for (const id of [a, b])
    await as(id, 'insert into public.foodday_p0_cloud_probe(run_id) values ($1)', [runId])
  for (const [id, other] of [
    [a, b],
    [b, a],
  ]) {
    assert.equal(
      (await as(id, 'select * from public.foodday_p0_cloud_probe where run_id=$1', [runId])).rows
        .length,
      1,
    )
    assert.equal(
      (
        await as(
          id,
          'select * from public.foodday_p0_cloud_probe where run_id=$1 and owner_id=$2',
          [runId, other],
        )
      ).rows.length,
      0,
    )
    await assert.rejects(
      as(id, 'insert into public.foodday_p0_cloud_probe(run_id,owner_id) values ($1,$2)', [
        runId,
        other,
      ]),
      /row-level security/,
    )
    assert.equal(
      (
        await as(
          id,
          "update public.foodday_p0_cloud_probe set note='forged' where run_id=$1 and owner_id=$2 returning *",
          [runId, other],
        )
      ).rows.length,
      0,
    )
    assert.equal(
      (
        await as(
          id,
          'delete from public.foodday_p0_cloud_probe where run_id=$1 and owner_id=$2 returning *',
          [runId, other],
        )
      ).rows.length,
      0,
    )
  }
  await assert.rejects(
    as(a, 'select public.foodday_p0_force_rollback($1)', [runId]),
    /foodday_p0_expected_rollback/,
  )
  assert.equal(
    (await as(a, 'select note from public.foodday_p0_cloud_probe where run_id=$1', [runId])).rows[0]
      .note,
    'phase0',
  )
  await assert.rejects(
    db.transaction(async (tx) => {
      await tx.exec('set local role anon')
      return tx.query('select * from public.foodday_p0_cloud_probe')
    }),
    /permission denied/,
  )
  await assert.rejects(
    db.transaction(async (tx) => {
      await tx.exec('set local role anon')
      return tx.query('insert into public.foodday_p0_cloud_probe(run_id) values ($1)', [runId])
    }),
    /permission denied/,
  )
  for (const id of [a, b]) {
    const removed = await as(
      id,
      'delete from public.foodday_p0_cloud_probe where run_id=$1 returning owner_id',
      [runId],
    )
    assert.deepEqual(removed.rows, [{ owner_id: id }])
  }
  assert.deepEqual((await db.query('select 1 from public.foodday_p0_cloud_probe')).rows, [])
})

test('cloud preflight is read-only, reports only readiness and catches name collisions', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const script = await readFile(
    new URL('../prototype/cloud-preflight.sql', import.meta.url),
    'utf8',
  )
  await db.exec(`create schema auth;
    create table auth.users (email_confirmed_at timestamptz, deleted_at timestamptz);
    insert into auth.users values (now(),null),(null,null),(now(),now());`)
  const check = async (
    table_name_free,
    function_name_free,
    two_confirmed,
    active_records,
    confirmed_count,
  ) => {
    await db.transaction(async (tx) => {
      await tx.exec('set transaction read only')
      assert.deepEqual((await tx.query(script)).rows, [
        { table_name_free, function_name_free, two_confirmed, active_records, confirmed_count },
      ])
    })
  }
  await check(true, true, false, 2, 1)
  await db.exec('insert into auth.users values (now(),null)')
  await check(true, true, true, 3, 2)
  await db.exec('create view public.foodday_p0_cloud_probe as select true as probe')
  await check(false, true, true, 3, 2)
  await db.exec(
    `create function public.foodday_p0_force_rollback(text) returns text language sql as 'select $1'`,
  )
  await check(false, false, true, 3, 2)
})
