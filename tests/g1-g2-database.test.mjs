import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const migration = await readFile(new URL('../migrations/002_v020_cloud_core.sql', import.meta.url), 'utf8')
const preflight = await readFile(new URL('../prototype/g1-readonly-preflight.sql', import.meta.url), 'utf8')
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const publicRecipe = 'recipe-001'
const privateRecipe = 'private-a'
const as = (db, owner, statement, values = []) => db.transaction(async (tx) => {
  await tx.exec('set local role authenticated')
  await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [owner])
  return tx.query(statement, values)
})
const asAnon = (db, statement, values = []) => db.transaction(async (tx) => {
  await tx.exec('set local role anon')
  return tx.query(statement, values)
})
async function setup() {
  const db = new PGlite()
  await db.exec(`create role authenticated nologin nobypassrls; create role anon nologin nobypassrls; create schema auth;
    create table auth.users (id uuid primary key, email_confirmed_at timestamptz);
    insert into auth.users(id,email_confirmed_at) values ('${A}',now()),('${B}',now());
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated;
    create table public.p0_probe(id integer);`)
  await db.exec(await readFile(new URL('../migrations/001_user_settings.sql', import.meta.url), 'utf8'))
  await db.exec(migration)
  await db.exec(`insert into public.ingredients(id,scope,canonical_name,category,base_unit) values ('tomato','public','番茄','蔬菜','g');
    insert into public.recipes(id,legacy_id,scope,name,category,base_servings,minutes,difficulty,steps,seed_version)
    values ('${publicRecipe}',1,'public','番茄炒蛋','荤菜',2,15,'easy','["切配","烹炒"]','v020-seed-2');
    insert into public.recipe_ingredients(recipe_id,ingredient_id,quantity,unit,scaling_rule,display_order)
    values ('${publicRecipe}','tomato',350,'g','linear',0);`)
  return db
}
test('G1 preflight is read-only and reports object shape without row data', async (t) => {
  const db = await setup(); t.after(() => db.close())
  const before = (await db.query("select count(*)::int as n from pg_class where relnamespace='public'::regnamespace")).rows[0].n
  await db.transaction(async (tx) => {
    await tx.exec('set transaction read only')
    const statements = preflight.split(/;\s*(?=select\s)/i).map((statement) => statement.trim()).filter(Boolean)
    const results = []
    for (const statement of statements) results.push(await tx.query(statement))
    assert.ok(results.some((result) => result.rows.length >= 1))
  })
  const after = (await db.query("select count(*)::int as n from pg_class where relnamespace='public'::regnamespace")).rows[0].n
  assert.equal(after, before)
  assert.deepEqual((await db.query("select count(*)::int as n from public.user_settings")).rows, [{ n: 0 }])
})
test('G2 public seed is readable while private rows and anonymous writes stay isolated', async (t) => {
  const db = await setup(); t.after(() => db.close())
  assert.equal((await asAnon(db, 'select count(*)::int as n from public.recipes')).rows[0].n, 1)
  await assert.rejects(asAnon(db, "insert into public.favorites(owner_id,recipe_id) values ($1,$2)", [A, publicRecipe]), /permission denied/)
  await as(db, A, `insert into public.ingredients(id,scope,canonical_name,category,base_unit) values ('custom-a','private','自定义食材','其他','g')`)
  await as(db, A, `insert into public.ingredient_aliases(ingredient_id,alias,alias_normalized) values ('custom-a','家里食材','家里食材')`)
  await as(db, A, `insert into public.recipes(id,scope,name,category,base_servings,minutes,difficulty,steps,seed_version) values ($1,'private','私人菜','素菜',2,20,'easy','["处理"]','private-v1')`, [privateRecipe])
  await as(db, A, `insert into public.recipe_ingredients(recipe_id,recipe_owner_id,ingredient_id,ingredient_owner_id,quantity,unit,scaling_rule,display_order) values ($1,$2,'custom-a',$3,2,'g','linear',0)`, [privateRecipe,A,A])
  await as(db, A, "insert into public.recipes(id,scope,name,category,base_servings,minutes,difficulty,steps,seed_version) values ('private-a-2','private','第二道私人菜','素菜',2,20,'easy','[\"处理\"]','private-v1')", [])
  assert.equal((await as(db, A, "select count(*)::int as n from public.recipes where scope='private'")).rows[0].n, 2)
  assert.equal((await as(db, A, 'select count(*)::int as n from public.recipes')).rows[0].n, 3)
  assert.equal((await as(db, B, 'select count(*)::int as n from public.recipes')).rows[0].n, 1)
  assert.equal((await as(db, B, 'select count(*)::int as n from public.ingredients')).rows[0].n, 1)
  await assert.rejects(as(db, B, `insert into public.favorites(owner_id,recipe_id,recipe_owner_id) values ($1,$2,$3)`, [B,privateRecipe,A]), /row-level security|permission denied|recipe_reference_denied/)
})
test('G2 meal snapshot, shopping ownership, duplicate defense, conflict and idempotency', async (t) => {
  const db = await setup(); t.after(() => db.close())
  let plan; const client = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  plan = (await as(db, A, `insert into public.meal_plans(client_uuid,meal_date,meal_type,people,appetite_factor) values ($1,'2026-12-22','dinner',2,1.00) returning id`, [client])).rows[0].id
  await as(db, A, `insert into public.meal_plan_items(meal_plan_id,recipe_id,recipe_owner_id,portion_factor,recipe_snapshot) values ($1,$2,null,1.00,$3)`, [plan,publicRecipe,JSON.stringify({id:publicRecipe,seedVersion:'v020-seed-2'})])
  await assert.rejects(as(db, A, `insert into public.meal_plan_items(meal_plan_id,recipe_id,recipe_owner_id,portion_factor,recipe_snapshot) values ($1,$2,null,1.00,$3)`, [plan,publicRecipe,'{}']), /duplicate key/)
  await as(db, A, `insert into public.shopping_lists(meal_plan_id) values ($1)`, [plan])
  const list = (await as(db, A, 'select id from public.shopping_lists where meal_plan_id=$1',[plan])).rows[0].id
  await as(db, A, `insert into public.shopping_list_items(list_id,item_key,item_type,ingredient_id,ingredient_owner_id,name_snapshot,unit,required_qty,suggested_qty,signature) values ($1,'tomato|g','recipe','tomato',null,'番茄','g',350,350,'sig')`, [list])
  assert.equal((await as(db, B, 'select count(*)::int as n from public.meal_plans')).rows[0].n, 0)
  await assert.rejects(as(db, B, `insert into public.shopping_lists(meal_plan_id) values ($1)`, [plan]), /row-level security|violates foreign key/)
  await assert.rejects(as(db, A, `update public.meal_plans set meal_date='2026-12-23',version=1 where id=$1`, [plan]), /foodday_version_conflict/)
  await as(db, A, `update public.meal_plans set meal_date='2026-12-23',version=2 where id=$1`, [plan])
  const firstOp = (await as(db, A, `select * from public.foodday_get_or_create_operation('menu.save','op-1','hash')`)).rows[0]
  assert.equal(firstOp.status, 'started')
  await as(db, A, `select * from public.foodday_finish_operation('menu.save','op-1','hash','succeeded','plan')`)
  const replayOp = (await as(db, A, `select * from public.foodday_get_or_create_operation('menu.save','op-1','hash')`)).rows[0]
  assert.equal(replayOp.replayed, true)
  await assert.rejects(as(db, A, `select * from public.foodday_get_or_create_operation('menu.save','op-1','different-hash')`), /foodday_idempotency_conflict/)
  const otherOp = (await as(db, B, `select * from public.foodday_get_or_create_operation('menu.save','op-1','different-hash')`)).rows[0]
  assert.equal(otherOp.status, 'started')
  await as(db, A, `select * from public.foodday_finish_operation('menu.save','op-1','different-hash','succeeded','bad')`).catch(() => {})
  await assert.rejects(as(db, A, `insert into public.operation_requests(operation_type,idempotency_key,payload_hash,status) values ('menu.save','direct','hash','started')`), /permission denied/)
  const concurrent = await Promise.all([
    as(db, A, `select * from public.foodday_get_or_create_operation('menu.save','concurrent','hash-2')`),
    as(db, A, `select * from public.foodday_get_or_create_operation('menu.save','concurrent','hash-2')`),
  ])
  assert.equal(concurrent.filter((result) => result.rows[0].replayed === false).length, 1)
  await as(db, A, `select * from public.foodday_finish_operation('menu.save','concurrent','hash-2','failed',null)`)
  const retry = (await as(db, A, `select * from public.foodday_get_or_create_operation('menu.save','concurrent','hash-2')`)).rows[0]
  assert.equal(retry.status, 'started')
  await assert.rejects(db.transaction(async (tx) => {
    await tx.exec('set local role authenticated')
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [A])
    await tx.query("select * from public.foodday_get_or_create_operation('menu.save','atomic','hash-3')")
    await tx.exec("insert into public.meal_plans(client_uuid,meal_date,meal_type,people,appetite_factor) values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','2026-12-22','dinner',0,1.00)")
  }), /check constraint|invalid input|Transaction was rolled back/)
  assert.equal((await as(db, A, "select count(*)::int as n from public.operation_requests where idempotency_key='atomic'")).rows[0].n, 0)
  await as(db, A, `delete from public.recipes where id=$1`, [privateRecipe])
  assert.equal((await as(db, A, 'select count(*)::int as n from public.meal_plan_items where meal_plan_id=$1',[plan])).rows[0].n, 1)
  await assert.rejects(db.transaction(async (tx) => {
    await tx.exec('set local role authenticated')
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[A])
    await tx.exec(`insert into public.meal_plans(client_uuid,meal_date,meal_type,people,appetite_factor) values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','2026-12-22','dinner',2,1.00); insert into public.meal_plans(client_uuid,meal_date,meal_type,people,appetite_factor) values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','2026-12-22','dinner',0,1.00);`)
  }), /(check constraint|invalid input|Transaction was rolled back)/)
  assert.equal((await as(db, A, `select count(*)::int as n from public.meal_plans where client_uuid='cccccccc-cccc-4ccc-8ccc-cccccccccccc'`)).rows[0].n, 0)
})
