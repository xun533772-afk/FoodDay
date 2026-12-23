-- FoodDay G1 read-only preflight. Run in a read-only transaction against the existing project.
-- No user rows, email addresses, IDs or credentials are returned.
select current_database() as database_name,
       current_user as database_role,
       current_setting('server_version') as server_version,
       pg_size_pretty(pg_database_size(current_database())) as database_size;

select n.nspname as schema_name, c.relname as object_name, c.relkind as object_kind,
       c.relrowsecurity as rls_enabled, c.relforcerowsecurity as force_rls
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid=c.relnamespace
where n.nspname in ('public','auth')
  and c.relkind in ('r','v','m','p')
  and c.relname in ('user_settings','ingredients','ingredient_aliases','recipes','recipe_ingredients','recipe_tags','favorites','meal_plans','meal_plan_items','shopping_lists','shopping_list_items','operation_requests','users')
order by n.nspname,c.relname;

select table_name,column_name,data_type,is_nullable
from information_schema.columns
where table_schema='public'
  and table_name in ('user_settings','ingredients','ingredient_aliases','recipes','recipe_ingredients','recipe_tags','favorites','meal_plans','meal_plan_items','shopping_lists','shopping_list_items','operation_requests')
order by table_name,ordinal_position;

select schemaname,tablename,policyname,cmd,roles
from pg_catalog.pg_policies
where schemaname='public'
  and tablename in ('user_settings','ingredients','ingredient_aliases','recipes','recipe_ingredients','recipe_tags','favorites','meal_plans','meal_plan_items','shopping_lists','shopping_list_items','operation_requests')
order by tablename,policyname;

select c.relname as table_name,has_table_privilege('anon',c.oid,'select') as anon_select,
       has_table_privilege('authenticated',c.oid,'select') as authenticated_select,
       has_table_privilege('authenticated',c.oid,'insert') as authenticated_insert,
       has_table_privilege('authenticated',c.oid,'update') as authenticated_update,
       has_table_privilege('authenticated',c.oid,'delete') as authenticated_delete
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r'
  and c.relname in ('user_settings','ingredients','ingredient_aliases','recipes','recipe_ingredients','recipe_tags','favorites','meal_plans','meal_plan_items','shopping_lists','shopping_list_items','operation_requests')
order by c.relname;

select tg.tgrelid::regclass::text as table_name,tg.tgname,pg_get_triggerdef(tg.oid) as definition
from pg_catalog.pg_trigger tg
where not tg.tgisinternal
  and tg.tgrelid::regclass::text in ('public.user_settings','public.ingredients','public.recipes','public.meal_plans','public.shopping_lists');

select p.oid::regprocedure::text as function_name,
       has_function_privilege('anon',p.oid,'execute') as anon_execute,
       has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute
from pg_catalog.pg_proc p
join pg_catalog.pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname like 'foodday_%'
order by function_name;

select to_regclass('public.user_settings') is not null as user_settings_exists,
       to_regclass('public.ingredients') is not null as ingredients_exists,
       to_regclass('public.recipes') is not null as recipes_exists,
       to_regclass('public.meal_plans') is not null as meal_plans_exists,
       to_regclass('public.shopping_lists') is not null as shopping_lists_exists,
       to_regclass('supabase_migrations.schema_migrations') is not null as migration_history_exists;
