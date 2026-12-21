-- FoodDay / main (PRODUCTION). Read only. No email addresses or user IDs returned.
-- Confirm the target in Dashboard separately. Stop if either name is occupied.
select
  pg_catalog.to_regclass('public.foodday_p0_cloud_probe') is null as table_name_free,
  not exists (
    select 1 from pg_catalog.pg_proc
    where pronamespace = 'public'::regnamespace and proname = 'foodday_p0_force_rollback'
  ) as function_name_free,
  count(*) filter (where email_confirmed_at is not null) >= 2 as two_confirmed,
  count(*) as active_records,
  count(*) filter (where email_confirmed_at is not null) as confirmed_count
from auth.users where deleted_at is null;
