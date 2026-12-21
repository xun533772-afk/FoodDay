-- FoodDay V0.1.0 user_settings final read-only verification
-- Run only after the user-approved migration. This file contains no INSERT/UPDATE/DELETE/DDL.

-- 1. Object presence and shape
select
  to_regclass('public.user_settings') as table_name,
  to_regprocedure('public.foodday_settings_revision()') as revision_function,
  (select count(*) from pg_policies where schemaname='public' and tablename='user_settings') as policy_count,
  (select count(*) from pg_trigger where tgrelid=to_regclass('public.user_settings') and not tgisinternal) as trigger_count;

select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema='public' and table_name='user_settings'
order by ordinal_position;

-- 2. RLS and policy definition
select relrowsecurity as rls_enabled, relforcerowsecurity as force_rls
from pg_class
where oid=to_regclass('public.user_settings');

select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname='public' and tablename='user_settings';

-- 3. Table and column privileges
select
  has_table_privilege('authenticated','public.user_settings','select') as auth_select,
  has_table_privilege('authenticated','public.user_settings','insert') as auth_insert_table,
  has_table_privilege('authenticated','public.user_settings','update') as auth_update_table,
  has_table_privilege('authenticated','public.user_settings','delete') as auth_delete,
  has_column_privilege('authenticated','public.user_settings','owner_id','insert') as owner_insert,
  has_column_privilege('authenticated','public.user_settings','version','insert') as version_insert,
  has_column_privilege('authenticated','public.user_settings','created_at','insert') as created_at_insert,
  has_column_privilege('authenticated','public.user_settings','updated_at','insert') as updated_at_insert,
  has_column_privilege('authenticated','public.user_settings','owner_id','update') as owner_update,
  has_column_privilege('authenticated','public.user_settings','version','update') as version_update,
  has_column_privilege('authenticated','public.user_settings','created_at','update') as created_at_update,
  has_column_privilege('authenticated','public.user_settings','updated_at','update') as updated_at_update,
  has_any_column_privilege('authenticated','public.user_settings','insert') as auth_any_insert,
  has_any_column_privilege('authenticated','public.user_settings','update') as auth_any_update;

-- Expected privilege results:
-- auth_select=true, auth_insert_table=true, auth_update_table=true, auth_delete=false
-- owner_insert=true, version_insert=false, created_at_insert=false, updated_at_insert=false
-- owner_update=false, version_update=false, created_at_update=false,
-- updated_at_update=false, auth_any_insert=true, auth_any_update=true.

-- 4. Constraints, foreign key and trigger
select conname, contype, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid=to_regclass('public.user_settings')
order by conname;

select tgname, pg_get_triggerdef(oid) as definition
from pg_trigger
where tgrelid=to_regclass('public.user_settings') and not tgisinternal;

-- 5. No anonymous table privileges. The policy also targets authenticated only.
select
  has_table_privilege('anon','public.user_settings','select') as anon_select,
  has_table_privilege('anon','public.user_settings','insert') as anon_insert,
  has_table_privilege('anon','public.user_settings','update') as anon_update,
  has_table_privilege('anon','public.user_settings','delete') as anon_delete;
-- Expected all false.

-- 6. Migration file and version control are checked outside SQL.
-- The migration is intentionally single-run and is not idempotent.


