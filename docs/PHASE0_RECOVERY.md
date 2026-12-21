# FoodDay 阶段 0 · P0-08 本地恢复与云备份手册

2026-12-17 · 本轮仅使用合成数据。唯一 Supabase 云项目没有被连接、导出或修改。真实导出需项目所有者另行确认范围。本流程不涉及 V0.1.0、生产恢复或付费服务。

## 1. 当前可用的本地环境

| 组件 | 检查结果与限制 |
|---|---|
| Windows | Windows 11 家庭版 23H2，22631 x64。32 GB 内存，准备前 C 盘约 126 GB 可用。固件虚拟化及 SLAT 已启用，Hypervisor 未运行。LanmanServer 自动启动且正在运行 |
| WSL 和 Docker | `wsl.exe` 存在，但 WSL 与 VirtualMachinePlatform 可选组件均未启用，未取得 WSL 2 版本。未发现 Docker 或 Podman。未修改系统设置 |
| 已有运行时 | VC++ x64 14.44.35211、PowerShell 7.7、Node 24.24.0、pnpm 11.25.0。后三者在本次开发终端可用，不保证普通终端 PATH 可用 |
| 新增便携工具 | PostgreSQL 17.12 的 postgres、initdb、pg_ctl、psql、pg_dump、pg_restore 和 Supabase CLI 3.6.0 均通过版本检查。未注册 Windows 服务，未改 PATH，未增加应用依赖 |
| Supabase 本地栈 | 在独立目录执行 `supabase init` 成功。`supabase/config.jsonc` 指定 PostgreSQL 17，未关联云项目。未启动容器，Auth、Storage、PostgREST 仍未验证 |

所有工具、私有日志和本地实例均位于 `%LOCALAPPDATA%\FoodDay-Recovery`，准备后合计约 907 MiB。`tools` 存放便携工具，`lab` 仅存合成实例、日志及加密测试归档，`local-stack` 存放本地 Supabase 配置，`vault` 留给后续获批的加密云备份，目前为空。根目录切断父目录权限继承，根目录与 vault 的 ACL 仅含当前用户和 SYSTEM，均未检测到重解析点。ACL 限制访问，不提供磁盘加密。不要将这些目录纳入同步盘、Git、静态托管或 CI。

**复现本轮验证**。在项目根目录的 PowerShell 7.4 或以上执行。脚本无连接串参数，只能生成独立合成实例，每次创建新目录，会额外占用磁盘。无需重复运行。

```powershell
$root = Join-Path $env:LOCALAPPDATA 'FoodDay-Recovery'
& "$root\tools\pg17\pgsql\bin\pg_dump.exe" --version
& "$root\tools\supabase.exe" --version
& .\tools\restore-lab.ps1
```

- [本地演练](../tools/restore-lab.ps1) 先清除进程中的 PG 连接变量，为源和目标分别初始化独立数据目录，逐个启动并核对数据目录。只监听 `127.0.0.1`，使用临时随机端口及 SCRAM 密码。源关闭后才启动目标。没有远程恢复入口。
- [数据夹具](../prototype/restore-fixture.sql) 在 `foodday_lab` 创建一张表、主键、函数、授权和强制 RLS 策略。两条合成记录分别为 1200 分与未知价格 NULL。两个无登录权限角色在目标单独创建，未验证角色导出、密码、生产对象所有者或 Supabase 身份服务。
- 本地源以只读会话 `pg_dump -Fc --schema=foodday_lab` 输出到内存。DPAPI CurrentUser 加密后才写入测试归档，另存 SHA-256。篡改密文后解密被拒。原件从磁盘读回，摘要通过，解密后用 `pg_restore --single-transaction --exit-on-error --no-owner` 导入新实例。数据库数据目录和日志含合成信息，未对它们做全卷加密。DPAPI 依赖本机用户环境，不足以应对换机或用户配置丢失。
- [恢复断言](../tests/restore-lab.sql) 在源和目标各执行一次。数据及 NULL、主键、匿名无读取授权、强制 RLS、A/B 各读一行、跨用户更新 0 行、伪造归属拒绝、函数写入后回滚均 PASS。身份由本地夹具模拟。最终残留运行实例 0、一次性密码文件 0、vault 文件 0。试运行产生的私有合成目录和两份加密样本保留在 lab，未自动删除。
- 调试记录。Windows `initdb` 不接受 `--pwfile=-`，现用受限目录的一次性随机文件并在 `finally` 移除。启动器改为只等待 `pg_ctl`。初次导入 `public` 与目标默认 schema 重名而停止，改用独立 schema 后通过。**真实 public 恢复仍须核对导入清单并单独测试**，不得靠删除目标 schema 或忽略报错处理。

## 2. 免费配置步骤

### 便携工具已经就绪

如需重建，先在仓库外新建仅本人和 SYSTEM 可访问的本地目录，再按下面的版本下载。PowerShell 使用 `Get-FileHash -Algorithm SHA256 -LiteralPath <文件路径>` 比对发布方校验值。下载版本不一致时须另查对应版本，不能照抄旧校验值。

1. [EDB Windows x64 PostgreSQL 二进制](https://www.enterprisedb.com/download-postgresql-binaries) 的 `postgresql-17.12-4-windows-x64-binaries.zip`，[校验入口](https://get.enterprisedb.com/postgresql/postgresql-17.12-4-windows-x64-binaries.zip.sha256)，本次 SHA-256 为 `a8cc32b7b87f849fe02f53a07a08f5f3fea1941bd607d347f1454e0502806a08`。将 pgsql 的 bin、lib、share 保留原层级放入 `tools\pg17\pgsql`。无需注册服务。
2. [Supabase CLI 3.6.0 发布页](https://github.com/supabase/cli/releases/tag/v3.6.0) 的 `supabase_3.6.0_windows_amd64.zip`，本次发布资产 SHA-256 为 `709cdf319a551d687df2f8c74621e6de2706d16b835a08f62f459b3d9516a072`。仅解压 `supabase.exe` 至 `tools`。不执行 login、link 或远程初始化。当前 `local-stack` 已初始化，无需再次 init。

### 完整 Supabase 栈还需本机容器

1. 打开 Windows 设置 → Windows 更新 → 检查更新。保存工作，按系统提供的免费更新升级到仍获支持的家庭版，再重启并运行 `winver`。微软已结束对本机 23H2 家庭版的维护。不要购买专业版或绕过兼容性检查。若无合适更新，保留现有原生 PostgreSQL 演练结果并暂停容器步骤。[微软版本周期](https://learn.microsoft.com/windows/release-health/windows11-release-information) · [家庭版生命周期](https://learn.microsoft.com/lifecycle/products/windows-11-home-and-pro)
2. 系统更新完成后，以管理员身份打开 PowerShell。此步骤将启用系统组件，需要本人操作并安排重启。只需 WSL 2 后端时可以不安装独立 Linux 发行版。[微软 WSL 安装](https://learn.microsoft.com/windows/wsl/install) · [命令选项](https://learn.microsoft.com/windows/wsl/basic-commands)

```powershell
wsl.exe --install --no-distribution
```

3. 重启后执行以下命令。没有 Linux 发行版时 `--list` 可能显示为空。Docker Desktop 的 WSL 2 后端也应使用微软当前支持的 WSL 更新版本。若更新失败，可参考微软官方 WSL 安装页，不修改防护策略。

```powershell
wsl.exe --update
wsl.exe --set-default-version 2
wsl.exe --version
wsl.exe --status
wsl.exe --list --verbose
```

4. 按 [Docker Desktop Windows 要求和下载](https://docs.docker.com/desktop/setup/install/windows-install/) 核对当时的 Windows 版本、家庭版适用条件与 WSL 要求。本次核对的 WSL 下限为 2.1.5。23H2 家庭/专业版维护已于 **2025-11-11** 结束；本机需先用 Windows Update 免费升级到当前仍受支持的版本并重启，不能把版本 23H2 误认为“可用”的 Docker 就绪环境。仅考虑个人使用、x86_64、WSL 2 后端与 Linux 容器。Docker Desktop 对个人/教育/非商业开源免费；商业场景须满足其小型企业授权条件，否则需要付费，遇到计费要求立即停止。本项目按个人非商业测试方案评估。若安装器不支持当前家庭版，或要求购买、升级、付费试用，停止安装。可改评估 [Supabase 支持的其他 Docker 兼容运行时](https://supabase.com/docs/guides/local-development/cli/getting-started)，如 [Podman Desktop](https://podman-desktop.io/docs/installation/windows-install)，无需同时安装两个引擎。
5. 启动 Docker Desktop，等待引擎就绪，打开新的普通 PowerShell。以下只检查工具。看到 Client 和 Server 两段版本、Linux 引擎、CLI 3.6.0 即可。只反馈成功与否或脱敏错误。不要把 `supabase status`、密钥、连接串、邮件或整屏配置发到聊天。

```powershell
docker version
docker info --format '{{.OSType}}'
$root = Join-Path $env:LOCALAPPDATA 'FoodDay-Recovery'
& "$root\tools\supabase.exe" --version
```

6. 后续先在 `local-stack` 检查端口冲突及本机回环绑定，关闭外发 SMTP、外部 OAuth、定时任务、Webhook 和外网访问，使用本地收件箱。容器首次拉取公开镜像需要网络与磁盘，先拉取再隔离。检查实际端口映射与出站限制，确认不会暴露局域网，再运行空栈和夹具。未验证隔离前不载入真实备份。运行 CLI 的终端可能显示本地凭证，禁止外传。停止时使用同一目录的本地 `stop`，不使用清卷选项。

## 3. 待批准的只读导出方案

**原始方案记录为未导出。** 2026-12-21 已在用户批准后完成迁移后 public schema 只读备份和本机隔离恢复。Auth 敏感身份、Storage 文件及配置清单仍未导出。建议先验证最小结构范围。未获准的类别不得随整库 dump 一并带出。下载也会消耗流量，先核对本账期剩余免费额度、预计数据库及图片体积、重试余量与本机空间，存在收费风险即停止。

| 类别 | 导出范围与排除项 | 隔离恢复及通过条件 |
|---|---|---|
| 数据库结构 | 仅已批准 schema，表、类型、序列定义、主外键、约束、索引、视图、函数、触发器、扩展版本与迁移历史清单。核对函数体内可能存在的秘密。托管基础结构、扩展和迁移历史另核对 | 在匹配 PostgreSQL 主版本及扩展的本地 Supabase 基线创建必要角色与扩展，检查已有 public 及受管对象冲突。按依赖恢复结构，比较定义和数量 |
| 业务数据 | 显式白名单内的表行、关联 ID、序列值、金额及 NULL。结构与数据应取同一一致快照。排除未授权身份、日志、会话、秘密及文件 | 保持 owner UUID、关联顺序和序列，核对行数、摘要、主外键、未知金额及孤立引用。若需 Auth 依赖但未批准，只能用合成数据演练 |
| Auth 账号 | 单独授权后才评估 `auth.users`、`auth.identities`、确认状态、关联 UUID、密码哈希及 MFA 等受管记录的支持与必要性。密码哈希也属敏感数据。默认不导出活动会话、刷新令牌、验证码和秘密。登录提供商、SMTP、回调与模板单列配置 | 使用版本匹配的本地 Auth 基础表，按可支持范围恢复身份映射，验证受控测试账号重新登录、原有归属与隔离。禁止向真实用户发信。哈希/MFA 不兼容时记录缺口，另议重新验证或改密，不能标完整恢复 |
| Storage 图片 | 分别清点桶、公开性、大小/MIME 限制、对象键、归属和元数据。经批准后通过只读 Storage API 分页下载实际文件，按对象计算 SHA-256，清单加密。不依赖临时签名 URL | 本地通过 Storage API 重建桶并恢复对象，验证对象键、字节数、SHA-256、归属、业务引用、本人可读、他人及匿名拒绝。避免直接插入元数据与上传双重建档 |
| 权限策略 | 自定义角色、成员关系、对象所有者、GRANT/REVOKE、默认权限、RLS 启用及强制标志、策略表达式、函数权限及 `storage.objects` 自定义策略。排除角色密码与平台管理角色的直接覆盖 | 映射预置角色后恢复授权和规则。以普通 A/B 和匿名身份测试读写、伪造归属、事务回滚及私有文件访问。管理员能看到行不算权限验收 |
| 平台配置 | 另列 Auth、邮件、域名、Edge Functions 源码版本及外部依赖。密钥仅记录需要重新配置的名称及保管方 | 本地重新注入专用测试配置。不得复用生产 JWT 签名密钥、SMTP 授权码、OAuth 密钥或真实外部回调 |

### 执行顺序与停止条件

1. **授权后才连接。** 核对唯一源项目及主版本，使用已有且具备必要读取权限的身份、验证服务器证书的 TLS 连接、直连或支持会话的连接池。凭证由本人在本机安全输入，不写进代码、命令行参数、终端历史或报告。无合适权限则记录缺口，不在云端建角色、改策略或绕过权限。导出会消耗读 I/O，并可能与 DDL 锁冲突，选择低峰期并设锁等待上限。
2. 只读核对版本、扩展、对象清单和数量。原生 PostgreSQL 可对批准的应用 schema 使用 `pg_dump --schema-only`，含数据时使用同一快照的 `pg_dump -Fc` 加显式范围。源连接设置 `default_transaction_read_only=on` 并核实，避免事务池，不执行迁移或写操作。PostgreSQL 客户端主版本不得低于源，优先一致。表级筛选不会自动纳入所有依赖，需比对清单。若 RLS、权限、超时或版本差异使结果不完整则停止。
3. 若采用 Supabase CLI 3.6.0，先复核当前 `db dump --help`、`--dry-run` 和远端目标识别。**官方当前文档明确 CLI dump 默认只导出 schema，不含业务行或自定义角色，并排除 `auth`、`storage` 及扩展 schema；**3.6.0 本机 help 也有 `--role-only` 与 `--data-only` 选项。因此不能把一份默认 dump 当完整备份。获批后，分别评估 roles、允许的业务 schema、显式白名单 data-only 与迁移历史；Auth/Storage 托管对象须另做兼容性方案，Storage 文件对象经 API 单独导出。按官方指引分别评估 `--role-only`、结构和 `--data-only --use-copy`。默认命令和受管 schema 处理随版本变化，不允许盲跑全库数据导出。CLI 未能保证授权边界或只读条件时不使用。多次导出及 Storage API 互不共享同一快照，选择无写入窗口并比对前后清单，发现差异重新安排。禁止把脚本、凭证或明文输出发到聊天。
4. 每次使用 `vault` 下新的日期加随机批次目录。真实数据先验证可跨设备恢复的加密方式、密钥另存及本机恢复卷保护。可选经校验的免费 age 工具及独立保管的密钥，先用合成数据离线解密验证。让导出流直接进入加密器，必须落地的中间文件置于经验证的加密工作卷。当前仅验证本机 DPAPI 样本，跨设备解密和真实工作卷保护待验证。文件清单记录范围、排除项、时间、版本、密文摘要和受保护的内容摘要。日志只留脱敏状态。`.gitignore` 仅作兜底，禁止向仓库复制任何备份。保留期限和离线副本位置由所有者指定。
5. 在无云凭证、无远端连接变量、无外发能力的全新本地目标，验证主机、端口、实例 ID、版本和空基线。核对 SHA-256，审阅 SQL 与 `pg_restore --list` 目录，拒绝未知函数、外部连接、意外覆盖命令和未授权对象。先配置角色、扩展及托管基础结构，再按依赖恢复表、身份和业务数据、序列、约束、索引及策略。普通 SQL 用 `psql -X --single-transaction -v ON_ERROR_STOP=1`，自定义归档用 `pg_restore --single-transaction --exit-on-error`。角色与所有者单独核对，不直接沿用夹具的 `--no-owner`。冲突即停，保留诊断并换新本地实例，不使用 `--clean`、远程 reset 或覆盖原库。
6. 逐项比对上表，单独验证 Storage 文件、身份登录及普通用户权限。未覆盖项标 BLOCKED，实测不符标 FAIL。恢复失败不改源库。完成后停止本地服务，按所有者确认的保留方案处置本地副本。**本轮零正式迁移、零云端恢复。**

参考 [Supabase 备份范围](https://supabase.com/docs/guides/platform/backups)、[官方导出与恢复](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)、[pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html)、[pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html)。




## 2026-12-18 用户验收调整

用户接受本地 PostgreSQL 合成数据加密备份恢复演练。Docker Desktop 与 WSL 2 暂不安装/启用，也不作为 V0.1.0 前置；仓库外工具和私密 vault 继续按原规则保护。此接受仅覆盖本地演练，不表示真实 Supabase 备份已通过。真实云端完整备份和隔离恢复延期至正式上线前，状态 DEFERRED/NOT RUN；未取得另行明确授权前仍不导出云端数据或修改数据库。

## 2026-12-21 迁移后真实 public schema 隔离恢复结果

用户批准使用迁移后的当前数据库状态补充备份，并批准本机隔离恢复。新增备份位于仓库外的 `C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\数据库备份\20261221-143416`。原有迁移前备份没有覆盖或删除。

本机使用已有 PostgreSQL 17.12 便携工具，在 `127.0.0.1:55258` 建立一次性临时实例，将 `public_schema.dump` 按 pre-data、data、post-data 顺序恢复到 `foodday_restore`。恢复前检查了归档清单、SHA-256 和目标地址，恢复后停止了临时 PostgreSQL 进程。

本次本机数据库恢复和合成权限验收为 PASS。验证覆盖 `user_settings` 11 个字段、真实备份行数、主外键、索引、函数、触发器、RLS、FORCE RLS、策略、authenticated 列权限、A/B 合成用户隔离、伪造归属插入拒绝和两个独立会话的 version 冲突。

该结果不代表 Auth 账号、Storage 图片对象、SMTP、回调地址、项目级设置或完整 Supabase 托管服务已经恢复。完整 Supabase 灾备继续保持 DEFERRED / NOT PASS，正式上线前仍需按分项清单完成覆盖审计和恢复方案确认。


## 目录例外说明

数据库备份、恢复环境和工具已复制到项目根目录的 `本地支持资料` 分类中。`restore-lab.ps1` 使用 `%LOCALAPPDATA%\FoodDay-Recovery` 的部分属于 Windows DPAPI 每用户系统目录例外，不进入 GitHub 上传副本。正式备份和恢复资料不得继续散落到该例外目录。

