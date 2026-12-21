begin;

create table public.user_settings (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete restrict,
  default_people smallint not null default 2 constraint user_settings_people_range check (default_people between 1 and 99),
  appetite smallint not null default 100 constraint user_settings_appetite_value check (appetite in (80,100,120)),
  takeaway_per_person integer constraint user_settings_takeaway_nonnegative check (takeaway_per_person >= 0),
  utility_enabled boolean not null default false,
  utility_amount integer constraint user_settings_utility_nonnegative check (utility_amount >= 0),
  auto_stock boolean not null default true,
  stock_first boolean not null default true,
  version integer not null default 1 constraint user_settings_version_positive check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_settings_utility_amount_required check (not utility_enabled or utility_amount is not null)
);
alter table public.user_settings enable row level security;
alter table public.user_settings force row level security;
revoke all on public.user_settings from public,anon,authenticated;
grant select,insert(owner_id,default_people,appetite,takeaway_per_person,utility_enabled,utility_amount,auto_stock,stock_first),update(default_people,appetite,takeaway_per_person,utility_enabled,utility_amount,auto_stock,stock_first) on public.user_settings to authenticated;
create policy own_settings on public.user_settings for all to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create function public.foodday_settings_revision() returns trigger language plpgsql security invoker set search_path='' as $$
begin new.version:=old.version+1;new.updated_at:=now();return new;end $$;
revoke all on function public.foodday_settings_revision() from public,anon,authenticated;
create trigger settings_revision before update on public.user_settings for each row execute function public.foodday_settings_revision();
commit;
