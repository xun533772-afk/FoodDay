-- Local-only synthetic source. Never run against an existing database.
create schema foodday_lab;
grant usage on schema foodday_lab to p0_member;
create table foodday_lab.p0_restore(id int primary key, owner_id text not null, cents integer);
insert into foodday_lab.p0_restore values (1,'A',1200),(2,'B',null);
alter table foodday_lab.p0_restore enable row level security;
alter table foodday_lab.p0_restore force row level security;
create policy p0_own on foodday_lab.p0_restore for all to p0_member
  using (owner_id=current_setting('foodday.fixture_owner', true))
  with check (owner_id=current_setting('foodday.fixture_owner', true));
grant select,update,insert on foodday_lab.p0_restore to p0_member;
create function foodday_lab.p0_abort() returns void language plpgsql security invoker set search_path='' as $$
begin
  update foodday_lab.p0_restore set cents=99;
  if not found then raise exception 'no owned row'; end if;
  raise exception using errcode='P0002', message='fixture rollback';
end $$;
revoke all on function foodday_lab.p0_abort() from public;
grant execute on function foodday_lab.p0_abort() to p0_member;
