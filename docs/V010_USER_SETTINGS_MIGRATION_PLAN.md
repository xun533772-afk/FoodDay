# V0.1.0 `user_settings` 云端迁移执行方案（待批准）

**状态：方案已编写，云端迁移未执行。**  **适用范围：V0.1.0 个人首次偏好。**

## 1. 当前检查结论

| 检查项 | 结论 | 证据/限制 |
|---|---|---|
| 仓库迁移记录 | 未发现已执行的正式 Supabase 迁移记录 | 仓库只有 `migrations/001_user_settings.sql`；没有 `supabase/migrations` 或迁移历史表 |
| 现有云端 `user_settings` | 按阶段 0 只读预检记录，表不存在 | 既有 `PGRST205` 记录；本方案仍要求执行前在 SQL Editor 重跑只读预检 |
| 既有业务表 | 不改动 | 本迁移只创建 `public.user_settings` 及其触发器函数/策略 |
| Auth 用户 | 不创建、删除或修改 | `owner_id` 只引用已有 `auth.users(id)` |
| Storage | 不涉及 | 不创建桶、不改对象和 Storage 策略 |
| 阶段 0 功能 | 设计为向后兼容 | 阶段 0 探测表、函数、策略已清理；邮箱 Auth 和 Pages 静态演示不依赖该表 |
| 游客数据 | 不上传 | 游客菜单/偏好使用本机游客键；只有登录账户点击保存才访问该表 |

**不能从普通 SQL 文件推断 Supabase 控制台的完整迁移历史。** 执行前应以 Dashboard 的实际项目和下方只读 SQL 结果为准。若发现同名表、函数、策略或非预期列，停止，不执行应用 SQL。

## 2. 本次迁移对象

### 表：`public.user_settings`

| 对象 | 作用 |
|---|---|
| `owner_id uuid` | 主键、关联 `auth.users(id)`、默认取当前登录用户 `auth.uid()` |
| `default_people smallint` | 1–99，默认 2 |
| `appetite smallint` | 80、100、120，默认 100 |
| `takeaway_per_person integer` | 人均外卖参考价，单位分，允许 NULL，非负 |
| `utility_enabled boolean` | 是否启用水电燃气估算 |
| `utility_amount integer` | 估算金额，单位分，非负；启用时必须有值 |
| `auto_stock boolean` | 是否自动加入库存，默认 true |
| `stock_first boolean` | 是否优先库存，默认 true |
| `version integer` | 乐观并发版本，正整数，默认 1 |
| `created_at/updated_at` | 创建和更新时间 |

主键已经提供 `owner_id` 索引；本次不需要额外索引。触发器 `settings_revision` 在更新前自动递增 `version` 并刷新 `updated_at`。

### 权限

- 开启并强制 RLS。
- 撤销 `public`、`anon`、`authenticated` 的默认全部权限。
- 只向 `authenticated` 授予必要的 `select`、`insert` 和业务字段 `update`。
- 不允许客户端更新 `owner_id`、`version`、时间字段。
- `own_settings` 要求 `owner_id = auth.uid()`，读、写、更新都只能作用于当前账号。
- 未验证邮箱的登录策略仍由 Supabase Auth 控制；本表不绕过邮箱验证。

## 3. 现有 SQL 审查

[migrations/001_user_settings.sql](../migrations/001_user_settings.sql) 已包含：表、约束、RLS、权限、策略、版本触发器和事务包装。

发现一项必须在云端执行前修正/确认的事项：原 SQL 不是安全重复执行脚本。重复运行会因同名表、策略、函数或触发器产生错误；这是可接受的“单次版本迁移”行为，但不能把它称为幂等。执行时必须先运行预检，成功后只运行一次，并保存执行结果。

另一个需要注意的客户端约束：更新请求必须只提交业务字段，并用保存时读取到的 `version` 作为条件；客户端不得提交 `version`。当前 V0.1.0 本地 store 已按此方式处理。首次插入使用默认 `owner_id = auth.uid()`，不能把游客数据自动写入云端。

## 4. 推荐执行 SQL

### 4.1 执行前只读预检

```sql
select
  to_regclass('public.user_settings') as table_name,
  to_regprocedure('public.foodday_settings_revision()') as revision_function,
  (select count(*) from pg_policies where schemaname='public' and tablename='user_settings') as policy_count,
  (select count(*) from pg_trigger where tgrelid=to_regclass('public.user_settings') and not tgisinternal) as trigger_count;

select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema='public' and table_name='user_settings'
order by ordinal_position;
```

预期首次执行：`table_name`、`revision_function` 为 NULL，策略和触发器计数查询不能因表不存在而报错。若已有同名表，停止并提交结果，不运行迁移。

### 4.2 正式迁移 SQL（用户单独确认后才可执行）

```sql
begin;

create table public.user_settings (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete restrict,
  default_people smallint not null default 2 constraint user_settings_people_range check (default_people between 1 and 99),
  appetite smallint not null default 100 constraint user_settings_appetite_value check (appetite in (80, 100, 120)),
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
revoke all on public.user_settings from public, anon, authenticated;
grant select on public.user_settings to authenticated;
grant insert (owner_id, default_people, appetite, takeaway_per_person,
  utility_enabled, utility_amount, auto_stock, stock_first)
  on public.user_settings to authenticated;
grant update (default_people, appetite, takeaway_per_person,
  utility_enabled, utility_amount, auto_stock, stock_first)
  on public.user_settings to authenticated;

create policy own_settings on public.user_settings
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create function public.foodday_settings_revision()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.foodday_settings_revision() from public, anon, authenticated;
create trigger settings_revision
before update on public.user_settings
for each row execute function public.foodday_settings_revision();

commit;
```

这段 SQL 仍然是一次性迁移；它不会覆盖已有数据。若任一步失败，事务回滚本次新建对象。不要把 `create table if not exists` 直接加入正式脚本来掩盖结构不一致。

## 5. 迁移后验证 SQL

```sql
select c.relname, c.relrowsecurity, c.relforcerowsecurity
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname='user_settings';

select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema='public' and table_name='user_settings'
order by ordinal_position;

select policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname='public' and tablename='user_settings';

select tgname, pg_get_triggerdef(oid)
from pg_trigger
where tgrelid='public.user_settings'::regclass and not tgisinternal;

select
  has_table_privilege('anon', 'public.user_settings', 'select') as anon_table_select,
  has_column_privilege('anon', 'public.user_settings', 'owner_id', 'select') as anon_owner_select,
  has_column_privilege('anon', 'public.user_settings', 'version', 'update') as anon_version_update,
  has_column_privilege('authenticated', 'public.user_settings', 'owner_id', 'select') as auth_owner_select,
  has_column_privilege('authenticated', 'public.user_settings', 'default_people', 'update') as auth_people_update,
  has_column_privilege('authenticated', 'public.user_settings', 'owner_id', 'update') as auth_owner_update,
  has_column_privilege('authenticated', 'public.user_settings', 'version', 'update') as auth_version_update,
  has_column_privilege('authenticated', 'public.user_settings', 'created_at', 'update') as auth_created_update,
  has_column_privilege('authenticated', 'public.user_settings', 'updated_at', 'update') as auth_updated_update,
  has_any_column_privilege('authenticated', 'public.user_settings', 'insert') as auth_any_insert,
  has_any_column_privilege('authenticated', 'public.user_settings', 'update') as auth_any_update;
```

预期：RLS 和 FORCE RLS 为 true；策略 1 条；触发器 1 条；`anon_table_select=false`；`anon_owner_select=false`；`anon_version_update=false`；`auth_owner_select=true`；`auth_people_update=true`；`auth_owner_update=false`；`auth_version_update=false`；`auth_created_update=false`；`auth_updated_update=false`。字段级权限必须使用 `has_column_privilege` 或 `has_any_column_privilege` 判断，不能用 `has_table_privilege` 代替。

使用两个已验证邮箱账号分别登录应用后：

1. 账号 A 保存一次偏好，刷新页面并确认读回相同值。
2. 账号 B 登录，确认看不到 A 的偏好，首次读取应为空或自己的记录。
3. 账号 B 保存自己的偏好，再切回 A，确认 A 的值不改变。
4. 在两个浏览器中同时编辑 A：先保存的一方成功；后保存的一方收到冲突提示，不覆盖先保存的数据。
5. 退出账号后确认游客菜单/偏好仍是游客本机数据，且不会自动导入账号数据。

不要通过 SQL Editor 手工 `set request.jwt.claim.sub` 冒充浏览器用户来替代真实 RLS 验证。

## 5.1 账号删除与外键策略

当前外键明确使用 `ON DELETE RESTRICT`，没有 `ON DELETE CASCADE`。删除 Auth 用户时，若该用户仍有 `user_settings` 行，数据库会拒绝删除。这是有意保守的默认行为，避免账号注销流程误删个人数据或在未来扩展业务表时产生连锁删除。

PRD 要求提供账号注销和个人数据删除，但没有确认“删除 Auth 用户时自动级联删除所有业务数据”的全局策略。由于这一决定会影响 profiles、收藏、私有菜谱、采购、库存、账本和历史快照，本次不添加 `ON DELETE CASCADE`，也不把该产品决策默认为已确认。

后续账号注销应由专门的、经过确认的服务端删除流程按业务表顺序执行，并记录备份、确认、分享失效和历史数据处理结果。该流程不属于本次迁移范围。

## 5.2 FORCE RLS 边界

`FORCE ROW LEVEL SECURITY` 会让表所有者也遵守 RLS，但 PostgreSQL 超级用户和具有 `BYPASSRLS` 属性的角色仍可绕过 RLS。Supabase 的 service role 也属于高权限路径。前端、网页、微信小程序和公开构建产物严禁使用 service role key，只能使用 publishable/anon key，并依赖 RLS。

## 6. 回滚方案

本迁移是新增空表。**执行前提是预检确认 `user_settings` 不存在且表中没有业务数据。** 如果迁移在事务内失败，Supabase SQL Editor 应回滚未提交对象，先查看错误，不重试未知状态。

如果迁移完整成功但尚未有业务数据，经用户再次确认后可使用以下回滚 SQL。回滚事务会锁定目标表，并在发现任何行时抛错回滚，绝不会删除包含用户数据的表：

```sql
begin;
set local lock_timeout = '3s';
lock table public.user_settings in access exclusive mode;

-- 只有空表才允许回滚。存在任何行时立即终止事务。
do $$
begin
  if exists (select 1 from public.user_settings limit 1) then
    raise exception 'Rollback refused: public.user_settings contains user data';
  end if;
end
$$;

drop trigger if exists settings_revision on public.user_settings;
drop function if exists public.foodday_settings_revision();
drop policy if exists own_settings on public.user_settings;
drop table if exists public.user_settings;
commit;
```

如果已经有真实用户偏好，禁止直接执行回滚 SQL。应先停止客户端写入，导出并核对该表，再决定前滚修复或由用户明确批准数据保留/迁移方案。前端回滚不会回滚数据库。

## 7. 备份与恢复方案

本机工具检查（2026-12-18）：PowerShell `Get-Command pg_dump, pg_restore, psql` 未发现 `pg_dump`、`pg_restore` 或 `psql` 命令。没有安装 Docker Desktop，也没有启用 WSL 2。本机目前不能直接执行 Supabase 远程数据库导出。安装 PostgreSQL 客户端工具前需要用户单独确认，本轮不安装。若用户批准，可只安装 Windows 原生 PostgreSQL 客户端组件，保存到仓库外私密目录并使用连接串的 SSL 参数。


本次迁移不需要导出真实数据才能编写方案；执行云端导出仍未获批准。正式执行前的最低备份方案：

1. 在项目根目录下的私密支持目录建立备份，例如 `C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\数据库备份\YYYYMMDD-HHmm\`，不要放进仓库、GitHub、同步盘或截图。
2. 保存 Supabase Dashboard 项目设置的脱敏记录、执行前对象清单、迁移 SQL、验证 SQL 和执行时间。
3. 若云端已有业务数据，按 Supabase 官方当前支持范围分别备份数据库结构/数据、Auth 配置与账号、Storage 元数据/对象；不要把普通 SQL dump 当作完整备份。
4. 对每个备份文件计算 SHA-256；恢复前核对哈希。
5. 恢复验证目标必须是本机隔离 PostgreSQL 或已批准的本地恢复环境，不能指向唯一云项目；本项目已通过合成 PostgreSQL 恢复演练，但真实 Supabase 全量备份恢复仍保留为正式上线前门槛。
6. 恢复后比对表、列、约束、索引、函数、触发器、RLS、Auth 和 Storage 对象清单，并用两个合成身份复测隔离。

恢复失败时在第一处错误停止，保留日志和校验信息，不继续向云端重试。

## 8. 风险与处理

| 风险 | 等级 | 处理 |
|---|---:|---|
| 误连其他 Supabase 项目 | 高 | 执行前核对 URL 的 project ref 和 Dashboard 项目名；不一致立即停止 |
| 同名表/函数/策略已存在 | 高 | 预检发现即停止，先人工比对结构 |
| RLS 授权过宽 | 高 | 迁移后运行权限 SQL；发现 anon 可读或跨账号可读即停止客户端联调 |
| 版本冲突被覆盖 | 高 | 客户端只按旧 version 条件更新；空结果显示冲突，不自动重试覆盖 |
| 迁移回滚误删数据 | 高 | 有数据后禁止直接 drop；采用前滚迁移 |
| Auth 用户不存在或未验证 | 中 | 外键拒绝孤儿设置；应用继续显示验证/登录错误 |
| 客户端与表尚未同步 | 中 | 迁移前应用只使用游客本机模式；迁移后再开真实保存验收 |
| 备份范围不完整 | 高 | 分开记录 DB、Auth、Storage、策略和配置覆盖范围，未覆盖项保持 BLOCKED |

## 9. 需要用户最终确认的动作

本报告不执行迁移、不导出数据、不修改云端。未来若要执行，需要用户单独明确批准：目标项目、备份范围与目录、执行时间、是否允许创建 `public.user_settings`、失败时采取回滚还是保留空表前滚。只有确认后才可进入 Supabase SQL Editor 的正式迁移步骤。

## 10.1 Windows 原生 pg_dump 备份准备（待工具安装批准）

当前电脑未发现 `pg_dump`、`pg_restore`、`psql`。不安装 Docker/WSL 的前提下，可使用 Windows 原生 PostgreSQL 客户端工具。安装前必须由用户单独确认。

获批后流程：

1. 从 PostgreSQL 官方 Windows 安装包选择客户端工具，安装或解压到仓库外目录。
2. 用 `Get-Command pg_dump, pg_restore, psql` 验证实际路径和版本。
3. 在项目根目录下的私密支持目录创建备份，例如 `C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\数据库备份\YYYYMMDD-HHmm\`。
4. 使用 Supabase Dashboard 的 Database connection string，选择与当前网络匹配的连接方式，并保留 SSL 要求。密码通过交互式提示或临时环境变量传入，不写入脚本、仓库或聊天。
5. 用 `pg_dump --schema-only` 导出结构，再用 `pg_dump --data-only --exclude-schema=auth --exclude-schema=storage` 导出业务数据。每个文件计算 SHA-256。
6. 另外记录 Auth、Storage 对象/元数据、RLS、回调和项目设置的覆盖范围，因为普通 `pg_dump` 不是完整 Supabase 备份。
7. 恢复只允许进入本机隔离 PostgreSQL 目标，先恢复结构，再恢复数据，最后复核约束、函数、触发器、RLS 和行数。

如果安装或连接失败，不执行迁移，由用户决定是否接受“新增空表、无既有 `user_settings` 数据”的风险。
## 10.2 客户端安装与真实备份状态更新 · 2026-12-18

用户已批准安装必要的 Windows 原生 PostgreSQL 客户端。当前已准备 PostgreSQL 17.6 的 `pg_dump`、`pg_restore` 和 `psql`，目录位于项目根目录的私密支持资料 `C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\开发工具\PostgreSQL\FoodDay-Tools\pg17-client-flat`。没有安装 PostgreSQL 服务器，没有创建本地数据库服务，没有安装 Docker Desktop 或启用 WSL 2。

真实 Supabase 备份尚未执行。`pg_dump` 需要数据库 host、端口、数据库名、用户名和数据库密码。`.env.local` 中的 Supabase URL 与 publishable key 不是数据库连接凭据。当前不能猜测、重置或把密码写入任何记录，因此云端备份状态是 BLOCKED。

备份执行手册为 [DB_BACKUP_RUNBOOK.md](DB_BACKUP_RUNBOOK.md)，脚本为 `tools/backup-supabase.ps1`。该脚本只导出 public schema 结构和业务数据，并记录 SHA-256 与 `pg_restore --list`。Auth、Storage 图片对象、项目设置、SMTP、回调、角色凭据和隔离恢复必须另行验证，不能把该脚本输出称为完整 Supabase 备份。

最终迁移前只读权限验证脚本为 [V010_USER_SETTINGS_VERIFY.sql](V010_USER_SETTINGS_VERIFY.sql)。它使用 `has_column_privilege` 与 `has_any_column_privilege`，并验证 authenticated 无 DELETE、不能在 INSERT 时指定版本和时间列。




