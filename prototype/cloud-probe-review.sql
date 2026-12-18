-- User approved phase-0 cloud probe on 2026-12-17. Execute only after verifying the FoodDay project and that all named objects are absent.
-- Uses one uniquely named probe table and one SECURITY INVOKER rollback function.
-- The two test sessions must be ordinary, independently confirmed Auth users.
-- Run setup once, test with both Auth JWTs, then run cleanup in the cleanup section.
begin;

create table public.foodday_p0_cloud_probe (
  run_id uuid not null,
  owner_id uuid not null default auth.uid(),
  note text not null default 'phase0',
  primary key (run_id, owner_id)
);

alter table public.foodday_p0_cloud_probe enable row level security;
alter table public.foodday_p0_cloud_probe force row level security;

create policy foodday_p0_cloud_probe_select_own
  on public.foodday_p0_cloud_probe for select to authenticated
  using (owner_id = (select auth.uid()));
create policy foodday_p0_cloud_probe_insert_own
  on public.foodday_p0_cloud_probe for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy foodday_p0_cloud_probe_update_own
  on public.foodday_p0_cloud_probe for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy foodday_p0_cloud_probe_delete_own
  on public.foodday_p0_cloud_probe for delete to authenticated
  using (owner_id = (select auth.uid()));

revoke all on table public.foodday_p0_cloud_probe from public, anon, authenticated;
grant select, insert, update, delete on table public.foodday_p0_cloud_probe to authenticated;

create function public.foodday_p0_force_rollback(p_run_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.foodday_p0_cloud_probe
  set note = 'must roll back'
  where run_id = p_run_id and owner_id = (select auth.uid());
  if not found then raise exception 'foodday_p0_probe_row_missing'; end if;
  raise exception 'foodday_p0_expected_rollback';
end;
$$;
revoke all on function public.foodday_p0_force_rollback(uuid) from public, anon;
grant execute on function public.foodday_p0_force_rollback(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;

-- TEST PLAN (run through REST/PostgREST while signed in as Auth users A and B):
-- 1. Insert one row as A, then one as B with the same random run_id.
-- 2. A selects run_id: exactly A's row. B selects: exactly B's row.
-- 3. A PATCH/DELETE B's owner_id row: zero rows affected; A inserting with B's owner_id: HTTP 403.
-- 4. Call rpc/foodday_p0_force_rollback(run_id) as A: expected SQL error; then select as A: its row's note remains 'owner-A'.
-- 5. Repeat anonymous select/insert: denied. Record HTTP status and row counts; never record JWTs.

-- CLEANUP (only after test evidence is recorded):
-- drop function if exists public.foodday_p0_force_rollback(uuid);
-- drop table if exists public.foodday_p0_cloud_probe;

