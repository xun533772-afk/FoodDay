-- Only the two local PostgreSQL fixture clusters created by tools/restore-lab.ps1.
-- Assert row contents, constraints and policy behavior again after restore.
do $$
begin
  if (select count(*) from foodday_lab.p0_restore) <> 2
    or not exists (select from foodday_lab.p0_restore where id=1 and owner_id='A' and cents=1200)
    or not exists (select from foodday_lab.p0_restore where id=2 and owner_id='B' and cents is null)
    or (select count(*) from pg_policies where tablename='p0_restore' and schemaname='foodday_lab') <> 1
    or not (select relrowsecurity and relforcerowsecurity from pg_class where oid='foodday_lab.p0_restore'::regclass)
    or has_table_privilege('p0_anon','foodday_lab.p0_restore','select') then
      raise exception 'fixture contents, RLS or grants differ';
  end if;
  begin
    insert into foodday_lab.p0_restore values (1,'A',1200);
    raise exception 'missing primary key';
  exception when unique_violation then null; end;
end $$;
begin;
set local role p0_member;
do $$
declare me text;
begin
  foreach me in array array['A','B'] loop
    perform set_config('foodday.fixture_owner',me,true);
    if (select count(*) from foodday_lab.p0_restore) <> 1
       or not exists (select from foodday_lab.p0_restore where owner_id=me) then
      raise exception 'isolation mismatch';
    end if;
    update foodday_lab.p0_restore set cents=1 where owner_id<>me;
    if found then raise exception 'cross-owner update'; end if;
    begin
      insert into foodday_lab.p0_restore values (3,'other',null);
      raise exception 'ownership check failed';
    exception when insufficient_privilege then null; end;
    begin
      perform foodday_lab.p0_abort();
      raise exception 'expected rollback';
    exception when sqlstate 'P0002' then null; end;
    if exists (select from foodday_lab.p0_restore where cents=99) then raise exception 'rollback failure'; end if;
  end loop;
end $$;
rollback;
