# FoodDay Supabase 只读备份运行手册

状态：迁移后 public schema 备份和本机隔离恢复已完成，完整 Supabase 灾备仍 DEFERRED。

## 1. 安全边界

- 备份目录统一位于项目根目录下受 ACL 保护且被 `.gitignore` 排除的私密目录，例如 `C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\数据库备份\20261218-1900`。
- 备份文件只能放入 `本地支持资料\数据库备份`，不得进入 `迭代版本`、GitHub、Pages 构建产物或公开同步目录。
- `.env.local` 中的 Supabase URL 和 publishable key 不能用于 `pg_dump`。数据库连接需要 Supabase Dashboard 提供的 PostgreSQL 连接信息和数据库密码。
- 密码只在本机命令运行期间通过安全提示进入临时进程环境变量，脚本不会写入密码文件、日志、代码或聊天记录。
- 本流程不执行迁移、DROP、TRUNCATE、DELETE、恢复到云端，也不修改 Auth、Storage 或项目设置。

## 2. 已安装工具

工具目录：`C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\开发工具\PostgreSQL\FoodDay-Tools\pg17-client-flat`

```powershell
& 'C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\开发工具\PostgreSQL\FoodDay-Tools\pg17-client-flat\pg_dump.exe' --version
& 'C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\开发工具\PostgreSQL\FoodDay-Tools\pg17-client-flat\pg_restore.exe' --version
& 'C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\开发工具\PostgreSQL\FoodDay-Tools\pg17-client-flat\psql.exe' --version
```

当前版本为 PostgreSQL 17.6。没有安装 `postgres.exe`，没有创建 PostgreSQL Windows 服务。客户端版本需要与 Supabase 当前数据库主版本兼容。连接前以 Dashboard 显示的数据库版本为准，若版本不兼容，先停止备份。

## 3. 用户需要提供的连接信息

请在 Supabase Dashboard 的当前 FoodDay 项目中进入 Database 页面，打开 Connect 或连接信息面板，选择适合当前网络的 PostgreSQL 连接方式。只在本机终端中使用以下信息：

- Host
- Port
- Database
- User
- Database password
- SSL mode，保持 `require`

不要把密码粘贴到聊天、截图、仓库或脚本中。不要重置密码。若 Dashboard 只显示连接串，复制到本机临时变量时应立即清除剪贴板和变量。

## 4. 运行备份

在 FoodDay 仓库根目录打开 PowerShell。先查看脚本帮助：

```powershell
Get-Help .\tools\backup-supabase.ps1 -Full
```

示例命令如下。示例中的主机、用户名和数据库名是占位符，不要照抄：

```powershell
.\tools\backup-supabase.ps1 `
  -HostName '<从 Supabase Connect 页面复制>' `
  -Port 5432 `
  -Database 'postgres' `
  -UserName '<从 Supabase Connect 页面复制>' `
  -BackupRoot 'C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\数据库备份'
```

脚本会创建按时间命名的私密目录，使用一次性密码提示，先执行只读连通性检查，再导出 `public` schema 的结构和业务数据。脚本不会导出 `auth`、`storage`、系统 schema 或角色密码哈希。

## 5. 输出文件及覆盖范围

| 文件 | 覆盖 | 不代表 |
| --- | --- | --- |
| `public_schema.dump` | `public` schema 的表、列、约束、索引、函数、触发器、策略相关定义可恢复内容 | Auth 用户、Auth 配置、Storage 对象、项目设置 |
| `public_data.dump` | `public` schema 业务数据 | Auth 账号、身份提供商、邮件配置、Storage 图片对象 |
| `public_schema.list.txt` | 结构归档目录清单 | 恢复成功 |
| `public_data.list.txt` | 数据归档目录清单 | 隔离恢复验证 |
| `manifest.sha256.txt` | 每个备份文件 SHA-256 | 数据内容正确或完整灾备 |
| `backup-metadata.txt` | 主机、端口、数据库、用户、时间和工具版本，不含密码 | 完整云项目备份 |

RLS 策略、函数和触发器若属于 `public` schema，通常包含在结构归档中，但必须通过清单和恢复后 SQL 复核。`FORCE RLS` 的实际角色行为需要在隔离恢复环境中单独验证。

## 6. Auth、Storage、权限与配置的单独记录

普通 `pg_dump` 不能作为完整 Supabase 备份。正式上线前还要分别处理：

- Auth 用户和身份映射，使用 Supabase 官方支持的 Auth 导出或管理流程，并单独保护导出文件。
- Auth 邮箱、回调、SMTP 和 OAuth 配置，保存非敏感配置清单，禁止把密钥写入仓库。
- Storage 对象元数据和图片对象，分别导出对象清单并按官方方式复制对象，不能只备份 `storage` 元数据表。
- RLS、Storage policy、函数、触发器和角色权限，恢复后用 SQL 清单逐项核对。禁止导出或保存完整 `pg_authid`，也不需要密码哈希。
- Realtime、项目级设置、Edge Functions 和 GitHub Secrets，按各自平台配置清单单独记录。

这些项当前仍为未完成的完整灾备验证，不能标记为 PASS。

## 7. 校验与恢复能力边界

脚本完成后会计算 SHA-256，并使用 `pg_restore --list` 检查归档可读。归档可读只证明文件格式和目录可解析，不能证明恢复成功。

本地恢复需要一个已经存在的隔离 PostgreSQL 目标。当前没有安装本地数据库服务器，因此本轮只完成客户端和备份准备。未来正式上线前必须在独立隔离环境恢复结构和数据，核对行数、约束、函数、触发器、RLS，并用两个测试身份复测隔离。不得把恢复命令指向正式 Supabase 项目。

## 8. 失败处理

- 连接失败：停止，不重置密码，不重试破坏性操作，检查 host、port、SSL、网络和密码。
- 权限不足：保留错误信息的脱敏摘要，停止并核对连接角色，不提升前端权限。
- 归档失败或 SHA-256 不一致：删除不完整的备份目录前先确认其中没有唯一证据，重新建立新的时间目录。
- 只完成 `public` 导出：状态写为“数据库 public schema 备份完成，完整 Supabase 灾备 BLOCKED”。
- 任何云端恢复需求都必须另行确认，当前授权不包含恢复。

## 9. 每次正式迁移前检查

1. 确认目标项目 ref 与本机项目一致。
2. 重新执行只读预检，确认 `user_settings`、版本函数、策略和触发器不存在。
3. 完成可读备份并保存 SHA-256。
4. 核对备份目录在仓库之外且未被 Git 跟踪。
5. 核对最终迁移 SQL 与已审查版本一致。
6. 补充权限验证，确认 `authenticated` 没有 DELETE 权限，不能在 INSERT 时自行指定 `version`、`created_at`、`updated_at`。
7. 仅在用户单独批准后执行正式迁移。

## 10. 迁移后和恢复后记录

记录执行时间、项目 ref、迁移文件 SHA-256、验证 SQL 结果、备份目录、归档 SHA-256、恢复目标和恢复结果。不得记录密码、service role key、Auth token 或图片隐私信息。
### Direct connection / Session pooler 连接检查补充 · 2026-12-18

本机只发现 IPv6 回环地址 `::1`，没有非回环全局 IPv6。Direct connection 主机 `db.<project-ref>.supabase.co` 解析到 AAAA 地址 `<supabase-ipv6-address>`，未解析到 A 记录，TCP 5432 测试失败。因此本机当前不具备 Direct connection 的 IPv6 路径。

已新增 `tools/check-supabase-connection.ps1`。它会先检查 DNS 和 TCP，再由本机隐藏输入密码，执行 `select current_database(), current_user, version();`。密码不会写入参数、文件或日志。

Supabase Dashboard 的 Connect 面板应作为 Host、Port、Database、User 的唯一来源。Direct connection 常见参数为 `db.<project-ref>.supabase.co`、5432、`postgres`、`postgres`。Session pooler 参数必须直接复制 Dashboard 显示的 pooler Host、Port 和 User，常见形式为 `*.pooler.supabase.com`、5432、`postgres.<project-ref>`、`postgres`。Session pooler 使用现有免费 Supabase 连接方式，不购买 IPv4 服务。

连接成功后输出中的 PostgreSQL `version()` 才是本项目云端实际版本依据。随后使用同一组 Host、Port、Database、User 运行 `tools/backup-supabase.ps1`，仍然只导出仓库外 public schema。
### SSL 参数修正 · 2026-12-18

修正 `tools/check-supabase-connection.ps1` 和 `tools/backup-supabase.ps1`。PostgreSQL 17.6 客户端帮助中没有 `--sslmode` 命令行选项，原参数会导致 `illegal option -- sslmode=require`。现在两个脚本都设置 `PGSSLMODE=require`，并从 `psql`、`pg_dump` 参数中移除非法选项，继续使用 `--no-password` 配合隐藏输入的临时 `PGPASSWORD`。

脚本会保存原有 `PGPASSWORD` 和 `PGSSLMODE` 值，结束时恢复原值，原来未设置的变量会删除。未关闭 SSL，未修改 Supabase 配置，未重置密码，未执行云端迁移。

## 2026-12-21 迁移后备份与本机 public schema 隔离恢复验收

本次使用现有 FoodDay Supabase 项目的 Session pooler 进行只读备份，没有执行云端迁移、恢复、删除或其他写入。

- 迁移后备份目录为 `C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\数据库备份\20261221-143416`。
- 原有迁移前备份 `C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\数据库备份\20261221-104314` 保留未修改。
- 云端 PostgreSQL 版本为 17.12，本次备份使用 PostgreSQL 17.6 客户端，隔离恢复使用已存在的 PostgreSQL 17.12 便携运行文件。
- `public_schema.dump`、`public_data.dump`、两个归档清单、连接记录和元数据均已生成。
- 6 个备份文件的 SHA-256 校验通过，两个 custom archive 的 `pg_restore --list` 检查通过。
- 备份时 `public.user_settings` 有 3 条真实业务数据，结构清单包含 `user_settings`、11 个字段、`foodday_settings_revision()`、`settings_revision`、外键、`own_settings` 策略和 RLS 标记。

本机隔离恢复目录为 `C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\数据库恢复\restore-20261221-145413`。恢复目标为 `127.0.0.1:55258/foodday_restore`，完成后临时 PostgreSQL 进程已停止。
备份和恢复树的 Windows ACL 已收紧为当前用户、SYSTEM 和本机 Administrators，已移除 `CodexSandboxUsers` 读取权限。ACL 修复后备份 SHA-256 仍通过。

- 结构恢复、业务数据恢复和恢复后摘要检查：PASS。
- 11 个字段、主键、外键、索引、函数、触发器、RLS、FORCE RLS 和策略：PASS。
- 恢复后真实备份行数：3 条。随后加入 3 个仅用于本地测试的合成用户行，最终本地测试行数为 6 条。
- 合成 `auth.users` 只用于外键兼容，不代表 Auth 用户恢复。
- 合成 `auth.uid()` 从 `request.jwt.claim.sub` 读取本地会话身份，A/B 隔离、伪造归属插入拒绝和系统字段列权限保护：PASS。
- 两个独立本地 PostgreSQL 会话同时以旧 `version=1` 更新同一行。第一个请求成功递增到 2，第二个请求返回 0 行，乐观并发冲突：PASS。
- Auth 账号、Storage 实际图片对象、SMTP、回调地址和项目级设置没有通过本次 public schema 恢复，仍为 DEFERRED / NOT RUN。

本轮遇到的本地兼容问题已经记录并修复。初始客户端平铺目录缺少 `share\postgres.bki`，已改用仓库外已有的完整 PostgreSQL 17.12 工具。空库自带 `public` schema，恢复前仅在本地临时库删除该空 schema，让归档创建自己的定义。恢复脚本还修正了空 `PGSSLMODE` 环境变量和默认 `version=1` 的并发测试假设。没有通过忽略错误获得 PASS。

恢复脚本为 `tools/restore-public-backup.ps1`。它只接受仓库外备份目录，目标固定为 `127.0.0.1`，不使用 `--clean`，不连接 Supabase，完成后停止临时实例。


## 目录整理后的备份路径

默认备份目录为项目根目录下的 `本地支持资料\数据库备份`。默认 PostgreSQL 客户端目录为 `本地支持资料\开发工具\PostgreSQL\FoodDay-Tools\pg17-client-flat`。脚本仍允许显式传入路径，但正式备份必须放入数据库备份分类目录并保留 SHA-256 和归档清单。

数据库恢复默认写入 `本地支持资料\数据库恢复`。恢复脚本拒绝将恢复目标指向其他项目目录。旧的仓库外目录仅作为历史资料保留，不再作为新备份的默认位置。




