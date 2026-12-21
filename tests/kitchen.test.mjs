import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'
import {dishes,cents,people,merge} from '../src/kitchen.ts'
test('T01 stable menu and explicit merge',()=>{
 assert.equal(new Set(dishes.map(d=>d.id)).size,50)
 assert.equal(new Set(dishes.map(d=>d.name)).size,50)
 assert.deepEqual(merge([2,3],[3,1,0,99]),[2,3,1])
})
test('T04 amounts preserve unknown and exact cents',()=>{
 assert.equal(cents(''),null);assert.equal(cents('0'),0);assert.equal(cents('12.09'),1209)
 for(const value of ['1.222','-1','1e2','NaN'])assert.throws(()=>cents(value))
 for(const value of ['0','100','2.5',''])assert.throws(()=>people(value))
 assert.equal(people('99'),99)
})
test('T03 isolated settings and stale writes in local Postgres',async t=>{
 const db=new PGlite();t.after(()=>db.close())
 await db.exec(await readFile('prototype/fixture.sql','utf8'))
 const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222'
 await db.exec(`create table auth.users(id uuid primary key); insert into auth.users values ('${a}'),('${b}');`)
 await db.exec(await readFile('migrations/001_user_settings.sql','utf8'))
 await db.exec('set role anon');await assert.rejects(db.query('select * from user_settings'),/permission denied/)
 await db.exec(`reset role; set role authenticated; set request.jwt.claim.sub='${a}'`)
 await db.exec('insert into user_settings(default_people) values (2)')
 assert.equal((await db.query('select takeaway_per_person from user_settings')).rows[0].takeaway_per_person,null)
 // Two devices can race on the first insert. The owner primary key makes the loser fail
 // instead of creating a second preference row.
 await assert.rejects(db.query('insert into user_settings(default_people) values (4)'), /duplicate key|unique constraint/i)
 assert.equal((await db.query('select count(*) as count from user_settings')).rows[0].count,1)
 await assert.rejects(db.query('update user_settings set default_people=0'),/check constraint/)
 await assert.rejects(db.query(`update user_settings set owner_id='${b}'`))
 const update='update user_settings set default_people=3 where version=1 returning version'
 assert.equal((await db.query(update)).rows[0].version,2);assert.equal((await db.query(update)).rows.length,0)
 await db.exec(`set request.jwt.claim.sub='${b}'`)
 assert.equal((await db.query('select * from user_settings')).rows.length,0)
 assert.equal((await db.query('update user_settings set default_people=5 returning *')).rows.length,0)
 await assert.rejects(db.query(`insert into user_settings(owner_id) values ('${a}')`),/row-level security/)
})

test('T03 migration review keeps column-level permissions and protected rollback',async()=>{
 const sql=await readFile('migrations/001_user_settings.sql','utf8')
 const plan=await readFile('docs/V010_USER_SETTINGS_MIGRATION_PLAN.md','utf8')
 assert.match(sql,/begin;[\s\S]*commit;/)
 assert.doesNotMatch(sql,/on delete cascade/i)
 assert.match(plan,/has_column_privilege/)
 assert.match(plan,/lock table public\.user_settings in access exclusive mode/)
 assert.match(plan,/Rollback refused: public\.user_settings contains user data/)
 assert.match(plan,/BYPASSRLS/)
})
