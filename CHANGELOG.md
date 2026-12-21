# CHANGELOG

## 2026-12-17 — V1.0.0 需求基线（未开发）
- 完成五轮讨论，确认产品名 FoodDay 饭饭日记。
- 确认 V1.0 产品范围、业务规则、双端技术栈、零额外费用门槛、唯一 Supabase 云项目、公开 GitHub 仓、阶段路线与验收。
- 当前尚未开发、测试或发布。下一步为阶段0技术验证。
## 2026-12-17 — 阶段 0 技术验证（未发布）
- 完成双端最小工程、PWA 与图片实验、会话及绑定原型、隔离 PostgreSQL 权限与恢复测试。
- 已执行公开站点访问与 SMTP 握手。依赖告警、真实后端、真机与大陆网络等缺口见 [报告](docs/TECH_VALIDATION.md)。
- 无正式迁移、云项目变更或发布。仍停留在阶段 0。

- 2026-12-17 补测既有项目，确认 H5 可读取 Auth 设置。修正浏览器离线测试的 Service Worker 接管等待。未发信、未写库。
- 2026-12-17 记录用户确认的自定义 SMTP 关闭状态和免费发件地址限制。未更改云配置。
- 2026-12-17 记录 QQ 邮箱和 Gmail 的本机 TLS 握手结果。未登录、未发信，P0-03 待云端验证。
- 2026-12-17 更新阶段 0 邮件验证方案为 QQ 邮箱发件，仅更新文档，未更改云设置。

- 2026-12-17 用户确认 QQ SMTP 已保存。新增独立本机邮件验证页，模拟验收通过，真实收信待测。
- 2026-12-17 用户确认收到注册验证邮件。已记录单次送达，登录、回调和密码重置待验。
- 2026-12-17 用户实测确认前拒绝登录、注册邮件回调和确认后密码登录通过。补充改密后新旧密码及重复回调的浏览器模拟测试。真实密码重置待验。
- 2026-12-17 修复本机登录页主按钮错误，分开注册、登录和密码重置。新增分步错误提示及模拟回归测试。用户反馈真实改密失败，待查。
- 2026-12-17 用户复测确认测试账号改密成功。待核实旧密码拒绝、新密码登录和已用重置链接失效。
- 2026-12-17 用户确认旧密码拒绝、新密码登录成功、已用链接不可再次改密，并确认测试邮箱不属于 Supabase 项目团队。T02 人工验收通过，P0-03 仍待核对零费额度、回调白名单和发信限制。
- 2026-12-17 增加模拟并发绑定冲突、绑定后会话与行级权限隔离测试。增加可选构建模块统计，双端均未匹配目标包路径，保留依赖审计告警。
- 2026-12-17 记录用户提供的 Supabase Free 用量、Auth SMTP/速率及 localhost URL 截图。新增待批准的临时云端 RLS/事务 SQL 与本机双账号测试页；新增 PGlite 文件快照导出/恢复检查、Cloudflare 静态预览配置及大陆网络指引。未执行云端 DDL、未部署。
- 2026-12-17 记录 Supabase Free 用量、Auth SMTP/速率及 localhost URL 截图。新增待批准临时云 RLS/事务 SQL 与本机双账号页；增强 PGlite 文件快照恢复；准备 Wrangler 静态预览和大陆网络指南。云 DDL 未执行，未部署。
- 2026-12-17 在 PGlite 验证云 RLS 草案；发现并修正事务探针主键冲突，现已确认更新回滚。仅隔离本地演练，不是云端证据。

- 2026-12-17 续验 Supabase 控制台截图：Free 用量未超限；记录 QQ SMTP 的 30 封/小时、60 秒间隔以及 localhost Site URL/空 redirect allowlist。复测本地 lint、类型检查、13 项单测与 Chrome/Edge 浏览器测试通过。真实云 DDL、部署及大陆/微信真机均未执行。

- 2026-12-17 用户批准阶段 0 临时云探测 DDL、双账号 RLS/事务验证及测试后清理。当前未找到 Dashboard 管理会话，未执行云端 DDL；增强探测页匿名写入拒绝及清理后 0 行复核，修正事务回滚文案。
- 2026-12-17 增加仅返回名称状态、账号计数且不含用户标识的云端只读预检，补测同名对象、账号条件、匿名写拒绝与清理后残留行。14 项本地测试、双端构建及双浏览器回归通过。区分预览可测项与待验证登录链路，补充恢复验收条件。内置浏览器显示管理登录页，未在云端执行 SQL。

- 2026-12-17 在 FoodDay Production Dashboard 执行只读 SELECT 预检：探测对象名无冲突，有效用户 1、邮箱已确认 1。未运行 DDL；等待用户本人准备第二个已验证账号。

- 2026-12-17 用户完成账号 B 的邮箱确认后，云端只读复查确认 2 个已确认账号，临时探测对象名仍可用。尚未执行临时初始化或 RLS/RPC 验证。

- 2026-12-17 FoodDay Production 真实双账号验证 14 条 PASS。拒绝跨账号写入与匿名访问，RPC 抛出预期错误后读回原值；管理端确认全表 0 行和临时对象匹配。当时尚未清理临时对象，未部署。

- 2026-12-17 项目所有者执行阶段 0 清理保护事务。返回表和函数均已移除；管理端独立只读复查 `true / true / 0`，确认临时表、回滚函数和 4 条附属策略均已移除。未删除 Auth 测试账号、未执行正式迁移或部署；仍停留在阶段 0。

- 2026-12-18 阶段 0 P0-08 在仓库外配置 PostgreSQL 17.12 与 Supabase CLI 3.6.0。新增合成夹具、恢复断言、Windows 隔离测试脚本及[分项备份手册](docs/PHASE0_RECOVERY.md)。本地加密恢复通过。未连接云项目、未导出云数据、未执行正式迁移或部署。


- 2026-12-18 按用户新决策调整阶段 0 验收节点：本地合成数据恢复由用户接受；云端完整备份恢复延至正式上线前；微信真机/绑定/资格/域名延至 V0.7.0。新增 H5 静态邮件回调测试页和 `pnpm build:preview`。修复 GHSA-p2ph-7g93-hw3m 传递依赖至 `@intlify/message-resolver@9.1.11`，audit high/critical 清零。公网部署、真实 HTTPS 回调及中国大陆测试尚待用户账号与设备配合；V0.1.0 未获批准。

- 2026-12-18 用户指定只使用 GitHub 与既有 Supabase 项目。移除 Wrangler/Cloudflare 及公开邮件回调打包方案；新增 GitHub Pages 无认证安全演示构建和 Actions workflow，强制不含 Supabase 公共配置及密码回调页面。按 GitHub Pages SaaS/敏感交易限制，正式登录网页不可部署于 Pages；此限制不阻塞获批后的 V0.1.0 本地开发。GitHub remote 尚未连接，Pages 线上部署 NOT RUN。

- 2026-12-18 修复 GitHub Actions Pages 构建失败：`setup-node` 不再依赖可能因上传遗漏而缺失的 `.node-version`，改为在 workflow 中显式固定 Node.js 24.24.0；本地 `.node-version` 继续保留。同步更新仓库外上传副本。尚未重跑 GitHub Actions；需提交修复后由用户重新运行。

- 2026-12-18 修复公开 GitHub 上传包的 Pages 构建失败：上传包按安全边界排除了 `prototype/`，但 `lint` 脚本仍引用该目录，导致 Actions 在 `pnpm lint` 阶段退出码 1。将公开构建 lint 范围调整为已上传的 `src`、`tests`、`tools` 和 `vite.config.ts`；阶段 0原型仍保留在本地项目中，不进入公开 Pages 包。

- 2026-12-18 修复公开 GitHub 上传包的 CI 依赖不一致：`tests/` 中的阶段 0单元测试引用 `prototype/`，而上传包此前排除了该目录，导致测试阶段会因模块或夹具缺失失败。经敏感信息复核后，将无真实凭证的 `prototype/` 测试源码纳入公开源码包；Pages 构建仍只上传 `dist/build/h5`，不会部署测试页面或邮箱认证页面。

- 2026-12-18 修复 GitHub Pages 空白页：公开仓库实际名为 `FoodDay`，项目 Pages 路径区分大小写；H5 的 Vite base、PWA 缓存路径此前误写为小写 `/foodday/`，线上 JS/CSS/Service Worker 均返回 404。统一改为 `/FoodDay/`，待重新部署并复核线上资源状态。

- 2026-12-18 用户确认 GitHub Pages 部署成功。线上 Chrome 复验首屏、草稿持久化、合成图片读取和离线刷新 PASS；修正 /FoodDay/ 大小写路径。大陆网络及认证回调仍未验证。


- 2026-12-18 用户批准阶段 0 验收并进入 V0.1.0。修复 Uni-app 页面入口、恢复 50 道菜名纯函数、修正游客/账号本机数据隔离、偏好版本冲突更新和迁移事务包装；完成 H5、mp-weixin、Pages 构建及本地回归。未执行云端迁移或正式发布。

- 2026-12-18 用户批准编写 V0.1.0 user_settings 云端迁移方案，但未批准执行。新增迁移、验证、回滚、备份恢复、风险及 Supabase 网页操作指南；修复 GitHub Pages 构建入口，公开产物恢复为阶段0无认证演示。

- 2026-12-18 完成 user_settings 迁移最终针对性审查：权限验证改用列级权限函数，外键明确 ON DELETE RESTRICT，补充 FORCE RLS/BYPASSRLS 边界，增加首次插入并发测试，并将回滚改为锁表后发现任何数据即拒绝。Windows 未发现 pg_dump/psql/pg_restore，未安装工具，完整云端备份保持待用户决定。
### 2026-12-18 PostgreSQL 客户端准备

- 已准备仓库外 PostgreSQL 17.6 Windows 客户端，未安装服务器服务。
- 新增 `docs/DB_BACKUP_RUNBOOK.md`、`docs/V010_USER_SETTINGS_VERIFY.sql` 和 `tools/backup-supabase.ps1`。
- 真实 Supabase 备份因缺少数据库连接信息暂为 BLOCKED，完整灾备仍延后至正式上线前。
- 未执行云端迁移、云端恢复、Auth 配置修改或 GitHub 推送。
### 2026-12-18 SSL 参数修正

修复 PostgreSQL 客户端脚本将 `--sslmode=require` 当作命令行参数传给 `psql` 和 `pg_dump` 的问题。现改为使用 `PGSSLMODE=require`，并保留 SSL 强制要求和密码清理逻辑。使用 PostgreSQL 17.6 客户端帮助及无效主机参数探针验证，未再出现非法 `sslmode` 参数错误。
### 2026-12-21 真实 public schema 备份完成

- Session pooler 连接和 PostgreSQL 17.12 版本查询通过。
- `public` schema 结构与业务数据备份完成。
- `pg_restore --list` 结构和数据归档检查通过。
- 6 个备份文件 SHA-256 逐项匹配。
- 未执行云端迁移、恢复或 GitHub 推送。
- 完整 Supabase 灾备和隔离恢复继续保留为未完成状态。
### 2026-12-21 迁移预检 SQL 修正

修复目标表不存在时对 `::regclass` 的强制转换错误。预检改用 `to_regclass('public.user_settings')`，避免在迁移前因对象不存在而报错。未执行迁移，未修改云端。

### 2026-12-21 user_settings 云端迁移执行与验证

- 用户在 FoodDay 现有 Supabase 项目 SQL Editor 中执行已批准的 `migrations/001_user_settings.sql`，结果为 `Success. No rows returned`。
- 迁移文件 SHA-256 与已审查版本一致：`368926C66510AF5713359FE6028B35F0156F541BA1655613266F71FA0CA02924`。
- 迁移后验证确认表、11 个字段、函数、RLS、FORCE RLS、策略、触发器及列级权限保护均符合预期。
- 匿名用户无表级读写权限，authenticated 用户无 DELETE 权限，不能写入或更新系统字段。
- 真实账号联调、业务数据隔离、并发测试和完整 Supabase 灾备仍未完成，未标记为通过。未推送 GitHub，未进入 V0.2.0。
### 2026-12-21 V0.1.0 真实账号联调

- 使用两个用户确认的专用测试账号完成真实 Supabase 登录、偏好保存、刷新恢复、账号隔离、匿名 REST 401 和并发旧版本冲突测试。
- 测试偏好 A 为 4/35，B 为 5/40，账号 A 重新读取后仍保持 A 的数据，未发现跨账号读取。
- 异常人数 0 被业务校验拒绝。
- 修复退出登录后旧认证成功提示残留，退出时重置认证模式、恢复状态和密码输入。
- 伪造 `owner_id` 真实请求及首次并发插入暂未执行，静态 RLS/列权限验证保持 PASS，不将未执行项目标记为通过。
- 未删除测试账号或测试行，未推送 GitHub，未进入 V0.2.0。- 2026-12-21 真实密码重置复测收到邮件并回到本地 `?code=...`，但因 PKCE verifier 不在当前浏览器上下文中未建立恢复会话，保持 NOT RUN。修复本地诊断提示，等待同一浏览器上下文复测；未修改云端配置。
- 2026-12-21 修复 PKCE 密码重置回调未显示设置新密码的问题：记录本地恢复意图，在恢复会话建立后显示设置新密码，更新或退出时清理标记。H5、mp-weixin、TypeScript、Lint 和 18 项自动化测试通过。
- 2026-12-21 用户确认账号 A 真实密码重置通过，新密码可登录，旧密码失效。密码未记录，Auth 配置未修改。
- 2026-12-21 修正版双账号 authenticated 联调 16/16 PASS：A 无法读取/更新 B，伪造 owner_id 插入和直接修改 owner_id 均被 42501 拒绝；version、updated_at 和冲突保护通过，测试后恢复 A 原偏好值。
- 2026-12-21 重新完成 V0.1.0 本地回归：typecheck、lint、18 项测试、浏览器测试 2/2、H5 和微信小程序构建均通过。PRD 范围复核完成。独立浏览器复测和首次并发插入保留未完成状态。
- 2026-12-21 用户确认独立浏览器配置文件偏好读取和首次并发插入通过；完整 Supabase 灾备与隔离恢复继续保留为正式上线前强制门槛。

### 2026-12-21 迁移后备份和 public schema 隔离恢复

- 使用现有 Session pooler 对迁移后的 FoodDay 数据库执行只读备份，备份目录位于仓库外，原迁移前备份保留。
- 备份时云端 PostgreSQL 17.12，`user_settings` 真实数据 3 行，结构和数据归档、归档清单及 SHA-256 校验通过。
- 使用已有 PostgreSQL 17.12 便携运行文件，在 `127.0.0.1` 临时数据库中恢复 public schema。
- 恢复后的结构、RLS、FORCE RLS、列权限、合成用户隔离和双会话 version 冲突测试通过，临时进程已停止。
- 新增 `tools/restore-public-backup.ps1`，没有连接云端恢复，也没有修改正式项目。
- Auth、Storage、SMTP、回调地址和项目设置不属于本次恢复范围，完整 Supabase 灾备继续 DEFERRED / NOT PASS。

## 2026-12-21 V0.1.0 最终产品验收准备

- 本地 H5 已启动，地址为 `http://localhost:3000/`。
- 新增 `docs/V010_FINAL_ACCEPTANCE.md`、`docs/PRODUCT_ACCEPTANCE_GUIDE.md` 和 `docs/GITHUB_MANUAL_UPLOAD.md`。
- 完成真实页面检查和不含账号信息的移动截图，桌面截图由浏览器测试生成。
- 清理未引用的 `src/App.vue.bak` 临时副本。
- 当前仓库没有提交，GitHub 上传和 v0.1.0 标签仍需用户手动操作并单独确认。
- 完整 Supabase 灾备、微信真机及账号绑定、正式网页认证部署和中国大陆网络矩阵继续 DEFERRED / NOT PASS。
- 2026-12-21 修复 `tools/build-pages.mjs` 的失败清理逻辑。构建异常时也会恢复 `src/pages.json`，避免本地开发入口残留为 GitHub Pages 技术验证页。已重跑 Pages 构建，源码入口恢复检查通过，产物不包含 Supabase URL 或 key 字面值。

## 2026-12-21 — GitHub Pages 切换到 V0.1.0 游客体验版

- Pages 默认入口切换为正式 `src/pages/Index.vue`，不再使用阶段 0 `Preview.vue` 作为默认首页。
- Pages 开放游客产品界面、本机菜单、本机偏好、50 道菜名、搜索、随机推荐、临时菜单和响应式布局。
- Pages 关闭真实邮箱认证、密码重置、Supabase Auth、数据库读写、Storage 和跨设备同步，并提供清晰提示。
- 构建使用 `/FoodDay/` 子路径和版本化 Service Worker 缓存，清理旧 `foodday-p0-*` 缓存。
- 本地 Pages 构建和浏览器验收通过。线上重新部署由用户手动完成，未执行 GitHub 推送。

## 目录整理记录

`docs/LOCAL_FILE_MANAGEMENT.md` 现作为长期文件管理规范。目录整理只复制不删除，公开 GitHub 副本与备份、恢复、真实数据和临时资料分离。新增的安全版本快照脚本拒绝覆盖已有版本目录。

## 2026-12-21 UI/UX 收尾优化

- 优化 `src/pages/Index.vue` 的统一设计变量、桌面侧栏、首页布局、菜谱卡片和手机底部导航。
- 新增 `docs/UI_DESIGN_SYSTEM.md` 和 `docs/V010_UIUX_RESPONSIVE_REPORT.md`。
- 保存 V0.1.0 优化前后真实运行截图到本地支持资料目录。
- 7 个浏览器模拟视口通过横向溢出和布局检查。
- H5、微信小程序和 GitHub Pages 游客构建通过。
- 未推送 GitHub，未进入 V0.2.0，等待最终人工体验验收。
