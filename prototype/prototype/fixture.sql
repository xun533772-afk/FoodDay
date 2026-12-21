-- Only for a new in-memory PGlite cluster. Do not apply to Supabase.
create role authenticated nologin nobypassrls;
create role anon nologin nobypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth to authenticated;
create table public.p0_probe (owner_id uuid not null, id uuid primary key default gen_random_uuid());
alter table public.p0_probe enable row level security;
create policy own on public.p0_probe for all to authenticated
  using (owner_id=auth.uid()) with check (owner_id=auth.uid());
grant select,insert,update,delete on public.p0_probe to authenticated;
create function public.p0_write(abort_test boolean) returns void language plpgsql
  security invoker set search_path = '' as $$
begin
  insert into public.p0_probe(owner_id) values(auth.uid());
  if abort_test then raise exception 'rollback probe'; end if;
end $$;
revoke all on function public.p0_write(boolean) from public;
grant execute on function public.p0_write(boolean) to authenticated;
