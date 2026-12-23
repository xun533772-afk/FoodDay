-- FoodDay V0.2.0 G2 additive cloud core migration
-- Design only until separately approved for formal Supabase execution.
-- This migration does not alter 001_user_settings.sql.
begin;

create table public.ingredients (
  id text primary key,
  scope text not null default 'private' check (scope in ('public','private')),
  owner_id uuid default auth.uid() references auth.users(id) on delete restrict,
  canonical_name text not null check (length(btrim(canonical_name)) > 0),
  category text not null check (length(btrim(category)) > 0),
  base_unit text not null check (length(btrim(base_unit)) > 0),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((scope = 'public' and owner_id is null) or (scope = 'private' and owner_id is not null)),
  unique (id, owner_id)
);

create table public.ingredient_aliases (
  id uuid primary key default gen_random_uuid(),
  ingredient_id text not null,
  ingredient_owner_id uuid default auth.uid(),
  alias text not null check (length(btrim(alias)) > 0),
  alias_normalized text not null check (length(alias_normalized) > 0),
  created_at timestamptz not null default now(),
  unique nulls not distinct (ingredient_id, ingredient_owner_id, alias_normalized)
);

create table public.recipes (
  id text primary key,
  legacy_id integer not null default 0 check (legacy_id >= 0),
  scope text not null default 'private' check (scope in ('public','private')),
  owner_id uuid default auth.uid() references auth.users(id) on delete restrict,
  source_recipe_id text,
  name text not null check (length(btrim(name)) > 0),
  description text not null default '',
  category text not null check (length(btrim(category)) > 0),
  base_servings smallint not null check (base_servings between 1 and 99),
  minutes smallint not null check (minutes > 0),
  difficulty text not null check (difficulty in ('easy','medium')),
  steps jsonb not null check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) > 0),
  cover jsonb not null default '{}'::jsonb,
  nutrition jsonb not null default '{}'::jsonb,
  seed_version text not null check (length(btrim(seed_version)) > 0),
  archived_at timestamptz,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((scope = 'public' and owner_id is null) or (scope = 'private' and owner_id is not null)),
  unique (id, owner_id)
);

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id text not null,
  recipe_owner_id uuid default auth.uid(),
  ingredient_id text not null,
  ingredient_owner_id uuid default auth.uid(),
  quantity numeric(14,3),
  unit text not null check (length(btrim(unit)) > 0),
  scaling_rule text not null check (scaling_rule in ('linear','fixed','to_taste')),
  is_seasoning boolean not null default false,
  note text,
  display_order smallint not null check (display_order >= 0),
  unique nulls not distinct (recipe_id, recipe_owner_id, display_order),
  check (quantity is null or quantity >= 0),
  check (scaling_rule = 'to_taste' or quantity is not null)
);

create table public.recipe_tags (
  id uuid primary key default gen_random_uuid(),
  recipe_id text not null,
  recipe_owner_id uuid default auth.uid(),
  tag text not null check (length(btrim(tag)) > 0),
  created_at timestamptz not null default now(),
  unique nulls not distinct (recipe_id, recipe_owner_id, tag)
);

create table public.favorites (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipe_id text not null,
  recipe_owner_id uuid,
  created_at timestamptz not null default now(),
  primary key (owner_id, recipe_id),
  foreign key (owner_id) references auth.users(id) on delete cascade
);

create table public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_uuid uuid not null,
  meal_date date not null,
  meal_type text not null check (meal_type in ('breakfast','lunch','dinner','other')),
  people smallint not null check (people between 1 and 99),
  appetite_factor numeric(3,2) not null check (appetite_factor in (0.80,1.00,1.20)),
  status text not null default 'draft' check (status in ('draft','planned','shopping','ready','completed','cancelled')),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, client_uuid),
  unique (id, owner_id)
);

create table public.meal_plan_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  meal_plan_id uuid not null,
  recipe_id text not null,
  recipe_owner_id uuid default auth.uid(),
  added_at timestamptz not null default now(),
  portion_factor numeric(3,2) not null check (portion_factor in (0.75,1.00,1.25)),
  overrides jsonb not null default '{}'::jsonb check (jsonb_typeof(overrides) = 'object'),
  recipe_snapshot jsonb not null check (jsonb_typeof(recipe_snapshot) = 'object'),
  unique (meal_plan_id, recipe_id),
  foreign key (meal_plan_id, owner_id) references public.meal_plans(id, owner_id) on delete cascade
);

create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  meal_plan_id uuid not null,
  status text not null default 'open' check (status in ('open','archived')),
  inventory_deduct_enabled boolean not null default false,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, meal_plan_id),
  unique (id, owner_id),
  foreign key (meal_plan_id, owner_id) references public.meal_plans(id, owner_id) on delete cascade
);

create table public.shopping_list_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  list_id uuid not null,
  item_key text not null check (length(btrim(item_key)) > 0),
  item_type text not null check (item_type in ('recipe','extra')),
  ingredient_id text,
  ingredient_owner_id uuid,
  name_snapshot text not null check (length(btrim(name_snapshot)) > 0),
  unit text not null check (length(btrim(unit)) > 0),
  required_qty numeric(14,3),
  available_qty_snapshot numeric(14,3),
  suggested_qty numeric(14,3),
  planned_qty numeric(14,3),
  checked boolean not null default false,
  source_recipe_ids text[] not null default '{}',
  source_snapshot jsonb not null default '[]'::jsonb check (jsonb_typeof(source_snapshot) = 'array'),
  signature text not null check (length(signature) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (list_id, item_key),
  foreign key (list_id, owner_id) references public.shopping_lists(id, owner_id) on delete cascade,
  check (required_qty is null or required_qty >= 0),
  check (available_qty_snapshot is null or available_qty_snapshot >= 0),
  check (suggested_qty is null or suggested_qty >= 0),
  check (planned_qty is null or planned_qty >= 0),
  check ((item_type = 'recipe' and ingredient_id is not null) or (item_type = 'extra' and ingredient_id is null))
);

create table public.operation_requests (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  operation_type text not null check (length(btrim(operation_type)) > 0),
  idempotency_key text not null check (length(btrim(idempotency_key)) > 0),
  payload_hash text not null check (length(btrim(payload_hash)) > 0),
  result_reference text,
  status text not null default 'started' check (status in ('started','succeeded','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, operation_type, idempotency_key)
);

create index meal_plans_owner_date_idx on public.meal_plans(owner_id, meal_date);
create index meal_plan_items_plan_idx on public.meal_plan_items(owner_id, meal_plan_id);
create index shopping_list_items_list_idx on public.shopping_list_items(owner_id, list_id);
create unique index recipes_public_legacy_id_unique on public.recipes(legacy_id) where scope='public';
create index recipes_owner_idx on public.recipes(owner_id, updated_at desc);
create index recipe_ingredients_ingredient_idx on public.recipe_ingredients(ingredient_id, ingredient_owner_id);

create function public.foodday_touch_updated_at() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'foodday_owner_immutable';
  end if;
  if new.created_at is distinct from old.created_at then
    raise exception 'foodday_created_at_immutable';
  end if;
  if tg_table_name in ('ingredients','recipes') then
    if new.id is distinct from old.id then
      raise exception 'foodday_id_immutable';
    end if;
    if new.scope is distinct from old.scope then
      raise exception 'foodday_scope_immutable';
    end if;
  end if;
  if tg_table_name in ('meal_plans','shopping_lists') then
    if new.version <> old.version + 1 then
      raise exception 'foodday_version_conflict';
    end if;
  end if;
  if tg_table_name = 'meal_plan_items' then
    if new.meal_plan_id is distinct from old.meal_plan_id or
       new.recipe_id is distinct from old.recipe_id or
       new.recipe_owner_id is distinct from old.recipe_owner_id or
       new.recipe_snapshot is distinct from old.recipe_snapshot or
       new.added_at is distinct from old.added_at then
      raise exception 'foodday_snapshot_immutable';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

create function public.foodday_check_recipe_reference() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (
    select 1 from public.recipes r
    where r.id = new.recipe_id
      and ((new.recipe_owner_id is null and r.scope = 'public' and r.owner_id is null)
        or (new.recipe_owner_id is not null and r.scope = 'private' and r.owner_id = new.recipe_owner_id))
      and (r.scope = 'public' or r.owner_id = (select auth.uid()))
  ) then raise exception 'foodday_recipe_reference_denied'; end if;
  return new;
end $$;

create function public.foodday_check_ingredient_reference() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (
    select 1 from public.ingredients i
    where i.id = new.ingredient_id
      and i.owner_id is not distinct from new.ingredient_owner_id
      and ((i.scope = 'public' and i.owner_id is null) or (i.scope = 'private' and i.owner_id = (select auth.uid())))
  ) then raise exception 'foodday_ingredient_reference_denied'; end if;
  return new;
end $$;

create function public.foodday_recipe_cleanup() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.favorites where recipe_id = old.id;
  return old;
end $$;

create function public.foodday_get_or_create_operation(
  p_operation_type text,
  p_idempotency_key text,
  p_payload_hash text
) returns table (
  owner_id uuid,
  operation_type text,
  idempotency_key text,
  payload_hash text,
  result_reference text,
  status text,
  created_at timestamptz,
  updated_at timestamptz,
  replayed boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := (select auth.uid());
  v_row public.operation_requests;
  v_replayed boolean := false;
begin
  if v_owner is null then raise exception 'foodday_auth_required'; end if;
  if length(btrim(coalesce(p_operation_type, ''))) = 0
     or length(btrim(coalesce(p_idempotency_key, ''))) = 0
     or length(btrim(coalesce(p_payload_hash, ''))) = 0 then
    raise exception 'foodday_invalid_operation_request';
  end if;
  insert into public.operation_requests(owner_id, operation_type, idempotency_key, payload_hash, status)
  values (v_owner, p_operation_type, p_idempotency_key, p_payload_hash, 'started')
  on conflict on constraint operation_requests_pkey do nothing
  returning * into v_row;
  if not found then
    select orq.* into v_row from public.operation_requests as orq
    where orq.owner_id = v_owner and orq.operation_type = p_operation_type and orq.idempotency_key = p_idempotency_key
    for update;
    if v_row.payload_hash <> p_payload_hash then
      raise exception 'foodday_idempotency_conflict';
    end if;
    if v_row.status = 'failed' then
      update public.operation_requests
      set status = 'started', result_reference = null, updated_at = now()
      where public.operation_requests.owner_id = v_owner and public.operation_requests.operation_type = p_operation_type and public.operation_requests.idempotency_key = p_idempotency_key
      returning public.operation_requests.* into v_row;
    else
      v_replayed := true;
    end if;
  end if;
  return query select v_row.owner_id, v_row.operation_type, v_row.idempotency_key,
    v_row.payload_hash, v_row.result_reference, v_row.status, v_row.created_at, v_row.updated_at, v_replayed;
end $$;

create function public.foodday_finish_operation(
  p_operation_type text,
  p_idempotency_key text,
  p_payload_hash text,
  p_status text,
  p_result_reference text default null
) returns public.operation_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := (select auth.uid());
  v_row public.operation_requests;
begin
  if v_owner is null then raise exception 'foodday_auth_required'; end if;
  if p_status not in ('succeeded','failed') then raise exception 'foodday_invalid_operation_status'; end if;
  select orq.* into v_row from public.operation_requests as orq
  where orq.owner_id = v_owner and orq.operation_type = p_operation_type and orq.idempotency_key = p_idempotency_key
  for update;
  if not found then raise exception 'foodday_operation_not_found'; end if;
  if v_row.payload_hash <> p_payload_hash then raise exception 'foodday_idempotency_conflict'; end if;
  if v_row.status = 'succeeded' and p_status = 'failed' then return v_row; end if;
  update public.operation_requests
  set status = p_status, result_reference = p_result_reference, updated_at = now()
  where public.operation_requests.owner_id = v_owner and public.operation_requests.operation_type = p_operation_type and public.operation_requests.idempotency_key = p_idempotency_key
  returning public.operation_requests.* into v_row;
  return v_row;
end $$;

create trigger ingredients_touch before update on public.ingredients for each row execute function public.foodday_touch_updated_at();
create trigger recipes_touch before update on public.recipes for each row execute function public.foodday_touch_updated_at();
create trigger meal_plans_touch before update on public.meal_plans for each row execute function public.foodday_touch_updated_at();
create trigger shopping_lists_touch before update on public.shopping_lists for each row execute function public.foodday_touch_updated_at();
create trigger operation_requests_touch before update on public.operation_requests for each row execute function public.foodday_touch_updated_at();
create trigger favorites_recipe_check before insert or update on public.favorites for each row execute function public.foodday_check_recipe_reference();
create trigger recipe_ingredients_recipe_check before insert or update on public.recipe_ingredients for each row execute function public.foodday_check_recipe_reference();
create trigger recipe_tags_recipe_check before insert or update on public.recipe_tags for each row execute function public.foodday_check_recipe_reference();
create trigger ingredient_aliases_ingredient_check before insert or update on public.ingredient_aliases for each row execute function public.foodday_check_ingredient_reference();
create trigger recipe_ingredients_ingredient_check before insert or update on public.recipe_ingredients for each row execute function public.foodday_check_ingredient_reference();
create trigger shopping_items_ingredient_check before insert or update on public.shopping_list_items for each row execute function public.foodday_check_ingredient_reference();
create trigger meal_item_recipe_check before insert or update on public.meal_plan_items for each row execute function public.foodday_check_recipe_reference();
create trigger recipe_cleanup after delete on public.recipes for each row execute function public.foodday_recipe_cleanup();

alter table public.ingredients enable row level security;
alter table public.ingredients force row level security;
alter table public.ingredient_aliases enable row level security;
alter table public.ingredient_aliases force row level security;
alter table public.recipes enable row level security;
alter table public.recipes force row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.recipe_ingredients force row level security;
alter table public.recipe_tags enable row level security;
alter table public.recipe_tags force row level security;
alter table public.favorites enable row level security;
alter table public.favorites force row level security;
alter table public.meal_plans enable row level security;
alter table public.meal_plans force row level security;
alter table public.meal_plan_items enable row level security;
alter table public.meal_plan_items force row level security;
alter table public.shopping_lists enable row level security;
alter table public.shopping_lists force row level security;
alter table public.shopping_list_items enable row level security;
alter table public.shopping_list_items force row level security;
alter table public.operation_requests enable row level security;
alter table public.operation_requests force row level security;

revoke all on public.ingredients, public.ingredient_aliases, public.recipes, public.recipe_ingredients, public.recipe_tags, public.favorites, public.meal_plans, public.meal_plan_items, public.shopping_lists, public.shopping_list_items, public.operation_requests from public, anon, authenticated;
grant select on public.ingredients, public.ingredient_aliases, public.recipes, public.recipe_ingredients, public.recipe_tags to anon, authenticated;
grant select, insert, update, delete on public.ingredients, public.ingredient_aliases, public.recipes, public.recipe_ingredients, public.recipe_tags, public.favorites, public.meal_plans, public.meal_plan_items, public.shopping_lists, public.shopping_list_items, public.operation_requests to authenticated;

-- Harden client writes: protected ownership, IDs, snapshots, versions and timestamps are not client-controlled.
revoke insert, update, delete on public.ingredients, public.ingredient_aliases, public.recipes, public.recipe_ingredients, public.recipe_tags, public.favorites, public.meal_plans, public.meal_plan_items, public.shopping_lists, public.shopping_list_items, public.operation_requests from authenticated;
grant insert (id, scope, canonical_name, category, base_unit) on public.ingredients to authenticated;
grant update (canonical_name, category, base_unit) on public.ingredients to authenticated;
grant delete on public.ingredients to authenticated;
grant insert (ingredient_id, alias, alias_normalized) on public.ingredient_aliases to authenticated;
grant update (alias, alias_normalized) on public.ingredient_aliases to authenticated;
grant delete on public.ingredient_aliases to authenticated;
grant insert (id, legacy_id, scope, source_recipe_id, name, description, category, base_servings, minutes, difficulty, steps, cover, nutrition, seed_version, archived_at) on public.recipes to authenticated;
grant update (source_recipe_id, name, description, category, base_servings, minutes, difficulty, steps, cover, nutrition, archived_at) on public.recipes to authenticated;
grant delete on public.recipes to authenticated;
grant insert (recipe_id, recipe_owner_id, ingredient_id, ingredient_owner_id, quantity, unit, scaling_rule, is_seasoning, note, display_order) on public.recipe_ingredients to authenticated;
grant update (quantity, unit, scaling_rule, is_seasoning, note, display_order) on public.recipe_ingredients to authenticated;
grant delete on public.recipe_ingredients to authenticated;
grant insert (recipe_id, recipe_owner_id, tag) on public.recipe_tags to authenticated;
grant update (tag) on public.recipe_tags to authenticated;
grant delete on public.recipe_tags to authenticated;
grant insert (recipe_id, recipe_owner_id) on public.favorites to authenticated;
grant delete on public.favorites to authenticated;
grant insert (client_uuid, meal_date, meal_type, people, appetite_factor, status) on public.meal_plans to authenticated;
grant update (meal_date, meal_type, people, appetite_factor, status, version) on public.meal_plans to authenticated;
grant delete on public.meal_plans to authenticated;
grant insert (meal_plan_id, recipe_id, recipe_owner_id, portion_factor, overrides, recipe_snapshot) on public.meal_plan_items to authenticated;
grant update (portion_factor, overrides) on public.meal_plan_items to authenticated;
grant delete on public.meal_plan_items to authenticated;
grant insert (meal_plan_id, status, inventory_deduct_enabled) on public.shopping_lists to authenticated;
grant update (status, inventory_deduct_enabled, version) on public.shopping_lists to authenticated;
grant delete on public.shopping_lists to authenticated;
grant insert (list_id, item_key, item_type, ingredient_id, ingredient_owner_id, name_snapshot, unit, required_qty, available_qty_snapshot, suggested_qty, planned_qty, checked, source_recipe_ids, source_snapshot, signature) on public.shopping_list_items to authenticated;
grant update (planned_qty, checked) on public.shopping_list_items to authenticated;
grant delete on public.shopping_list_items to authenticated;
grant select on public.operation_requests to authenticated;
grant select on public.favorites, public.meal_plans, public.meal_plan_items, public.shopping_lists, public.shopping_list_items to authenticated;
grant references (id, owner_id) on public.meal_plans to authenticated;
grant select, references on public.meal_plans to authenticated;
grant insert (id, owner_id) on public.meal_plans to authenticated;
grant execute on function public.foodday_get_or_create_operation(text,text,text) to authenticated;
grant execute on function public.foodday_finish_operation(text,text,text,text,text) to authenticated;


create policy ingredients_read on public.ingredients for select to anon, authenticated using ((scope = 'public' and owner_id is null) or (scope = 'private' and owner_id = (select auth.uid())));
create policy ingredients_private_insert on public.ingredients for insert to authenticated with check (scope = 'private' and owner_id = (select auth.uid()));
create policy ingredients_private_update on public.ingredients for update to authenticated using (scope = 'private' and owner_id = (select auth.uid())) with check (scope = 'private' and owner_id = (select auth.uid()));
create policy ingredients_private_delete on public.ingredients for delete to authenticated using (scope = 'private' and owner_id = (select auth.uid()));

create policy aliases_read on public.ingredient_aliases for select to anon, authenticated using (exists (select 1 from public.ingredients i where i.id=ingredient_id and i.owner_id is not distinct from ingredient_owner_id and ((i.scope='public' and i.owner_id is null) or (i.scope='private' and i.owner_id=(select auth.uid())))));
create policy aliases_private_insert on public.ingredient_aliases for insert to authenticated with check (ingredient_owner_id=(select auth.uid()) and exists (select 1 from public.ingredients i where i.id=ingredient_id and i.owner_id=(select auth.uid()) and i.scope='private'));
create policy aliases_private_update on public.ingredient_aliases for update to authenticated using (ingredient_owner_id=(select auth.uid())) with check (ingredient_owner_id=(select auth.uid()));
create policy aliases_private_delete on public.ingredient_aliases for delete to authenticated using (ingredient_owner_id=(select auth.uid()));

create policy recipes_read on public.recipes for select to anon, authenticated using ((scope='public' and owner_id is null and archived_at is null) or (scope='private' and owner_id=(select auth.uid())));
create policy recipes_private_insert on public.recipes for insert to authenticated with check (scope='private' and owner_id=(select auth.uid()));
create policy recipes_private_update on public.recipes for update to authenticated using (scope='private' and owner_id=(select auth.uid())) with check (scope='private' and owner_id=(select auth.uid()));
create policy recipes_private_delete on public.recipes for delete to authenticated using (scope='private' and owner_id=(select auth.uid()));

create policy recipe_ingredients_read on public.recipe_ingredients for select to anon, authenticated using (exists (select 1 from public.recipes r where r.id=recipe_id and r.owner_id is not distinct from recipe_owner_id and ((r.scope='public' and r.owner_id is null and r.archived_at is null) or (r.scope='private' and r.owner_id=(select auth.uid())))));
create policy recipe_ingredients_private_insert on public.recipe_ingredients for insert to authenticated with check (recipe_owner_id=(select auth.uid()));
create policy recipe_ingredients_private_update on public.recipe_ingredients for update to authenticated using (recipe_owner_id=(select auth.uid())) with check (recipe_owner_id=(select auth.uid()));
create policy recipe_ingredients_private_delete on public.recipe_ingredients for delete to authenticated using (recipe_owner_id=(select auth.uid()));

create policy recipe_tags_read on public.recipe_tags for select to anon, authenticated using (exists (select 1 from public.recipes r where r.id=recipe_id and r.owner_id is not distinct from recipe_owner_id and ((r.scope='public' and r.owner_id is null and r.archived_at is null) or (r.scope='private' and r.owner_id=(select auth.uid())))));
create policy recipe_tags_private_insert on public.recipe_tags for insert to authenticated with check (recipe_owner_id=(select auth.uid()));
create policy recipe_tags_private_update on public.recipe_tags for update to authenticated using (recipe_owner_id=(select auth.uid())) with check (recipe_owner_id=(select auth.uid()));
create policy recipe_tags_private_delete on public.recipe_tags for delete to authenticated using (recipe_owner_id=(select auth.uid()));

create policy favorites_own_read on public.favorites for select to authenticated using (owner_id=(select auth.uid()));
create policy favorites_own_insert on public.favorites for insert to authenticated with check (owner_id=(select auth.uid()));
create policy favorites_own_update on public.favorites for update to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create policy favorites_own_delete on public.favorites for delete to authenticated using (owner_id=(select auth.uid()));

create policy meal_plans_own_all on public.meal_plans for all to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create policy meal_plan_items_own_all on public.meal_plan_items for all to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create policy shopping_lists_own_all on public.shopping_lists for all to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create policy shopping_items_own_all on public.shopping_list_items for all to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create policy operation_requests_own_all on public.operation_requests for all to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));

revoke all on function public.foodday_touch_updated_at() from public, anon, authenticated;
revoke all on function public.foodday_check_recipe_reference() from public, anon, authenticated;
revoke all on function public.foodday_check_ingredient_reference() from public, anon, authenticated;
revoke all on function public.foodday_recipe_cleanup() from public, anon, authenticated;

commit;





