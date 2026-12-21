# FoodDay V0.1.0 本地开发与迁移方案补充

## 当前状态

阶段 0 已获用户批准，V0.1.0 正在本地开发。`user_settings` 云端迁移已执行，迁移后结构与静态权限验证已通过。真实账号自动化测试和业务数据联调已完成，本机 public schema 隔离恢复已通过，完整灾备仍 DEFERRED。

## GitHub 手动上传清单

可上传到公开 `fooday` 仓库的文件范围包括 `src/`、`tests/`、`tools/`、`prototype/`、`migrations/001_user_settings.sql`、`docs/`、`README.md`、`CHANGELOG.md`、`AGENTS.md`、构建配置、锁文件及 `.github/workflows/pages.yml`。

禁止上传 `.env.local`、任何真实凭证、服务角色密钥、令牌、`dist/`、`node_modules/`、日志、截图、备份、数据库导出、真实用户数据、Auth 导出和 Storage 对象。

## V0.1.0 当前范围与遗漏

本地已经覆盖游客选菜、搜索、随机推荐、临时菜单、邮箱认证入口、密码重置入口和偏好表单基础。以下仍未完成或不得冒充完成。

- 首次引导的跳过/稍后设置流程需要补齐。
- 登录后游客草稿预览和用户确认导入尚未完成。
- 真实云端个人偏好读取/写入等待用户联调确认。`user_settings` 迁移已经完成，尚未写入真实测试偏好数据。
- Storage 权限与图片上传不在本阶段已验证范围。
- 完整菜谱食材、步骤、图片、用量和采购计算属于 V0.2.0。
- 微信真机登录、绑定、合法域名和发布条件属于 V0.7.0。
- 收藏、私有菜谱、历史记录、账本和库存不应在 V0.1.0 伪造为完成。

## 本轮测试状态

- `pnpm lint`：PASS，保留组件命名和全局样式提示。
- `pnpm typecheck`：PASS。
- `pnpm test`：PASS，17/17。
- `pnpm test:mail`：PASS，1/1，使用模拟响应。
- `pnpm build:h5`：PASS。
- `pnpm build:mp-weixin`：PASS，仅编译验证。
- `pnpm build:pages`：PASS，已切换到阶段 0 `Preview` 页面，不包含 V0.1.0 账号表单或 Supabase 配置。
- `FOODDAY_STATIC_PREVIEW=1 pnpm test:browser`：PASS，2/2，覆盖静态演示 PWA 和画布压缩。
- 真实账号自动化、微信真机和中国大陆网络：NOT RUN/BLOCKED。

## 页面截图

最新本地静态阶段 0 演示截图：`test-results/p0.png`。它只显示离线草稿、本地图片和 Auth 可达性探针，不是 V0.1.0 登录页面，也不代表真实账号验证通过。


## 最终迁移审查修正 · 2026-12-18

- 权限验证改为 `has_column_privilege` / `has_any_column_privilege`，分别检查普通用户可更新字段和不可更新的 `owner_id`、`version`、`created_at`、`updated_at`。
- 外键明确为 `ON DELETE RESTRICT`。PRD 要求注销和个人数据删除，但级联删除全业务数据仍需独立产品决策，本迁移不默认加入级联。
- 文档补充 `FORCE RLS` 对超级用户/BYPASSRLS 角色的边界，并继续禁止前端使用 service role key。
- 本地新增首次插入并发冲突测试。
- 回滚 SQL 改为锁表并在检测到任何用户行时抛错回滚。
- 该条属于 2026-12-18 的历史状态。PostgreSQL 17.6 客户端已准备，真实 `public` schema 备份已于 2026-12-21 完成。

## 2026-12-21 user_settings 云端迁移验证结果

- Supabase SQL Editor 执行结果：`Success. No rows returned`。
- 迁移文件 SHA-256：`368926C66510AF5713359FE6028B35F0156F541BA1655613266F71FA0CA02924`。
- 表、函数、RLS、FORCE RLS、策略、触发器和 11 个字段：PASS。
- 匿名权限、authenticated DELETE 权限和系统字段列级写入保护：PASS。
- 真实账号偏好写入/读取、刷新恢复、跨账号隔离、游客隔离、并发冲突：待用户确认后联调。
- 完整 Supabase 灾备和隔离恢复：DEFERRED，正式上线前必须完成。
## 2026-12-21 真实账号联调阶段

已使用用户确认的两个专用测试账号完成真实 Supabase 联调。账号 A 和 B 的邮箱地址、密码、Token 与用户 ID 不写入仓库文档。

- 登录、偏好首次保存、修改、刷新恢复：PASS。
- 账号 A 与账号 B 的真实数据隔离：PASS。A 保持 4/35，B 独立保存 5/40。
- 匿名 REST 读取：PASS，HTTP 401。
- 两个本地会话的旧版本更新冲突：PASS。
- 用餐人数异常输入：PASS，0 被拒绝。
- 账号 A/B 测试数据保留，未删除账号或行。
- 伪造 `owner_id` 的真实请求：PASS，双账号普通 authenticated 实测 A 无法读取、插入或更新 B 的数据。
- 两设备首次并发插入：NOT RUN，避免删除已有测试数据来重置场景。
- 真实密码重置邮件：本轮未重复发送，阶段 0已有人工通过证据。

本轮修复退出登录后旧“登录成功”提示残留。`pnpm lint`、`pnpm typecheck` 和 `pnpm test` 通过，单元测试 18/18。
## 2026-12-21 密码重置回调问题

账号 A 的重置邮件已送达，点击后返回本地 `?code=...`，但未建立恢复会话。原因是 PKCE code verifier 不在当前打开链接的浏览器存储中，属于浏览器上下文不一致或原请求上下文已丢失。不得将此结果标记为密码重置通过。

已在 `src/stores.ts` 增加本地诊断提示。下一次复测应在同一浏览器中先打开 FoodDay 的“忘记密码”并发送邮件，再在该浏览器中打开邮件链接。设置新密码的最终提交仍由用户手动完成。

## 2026-12-21 密码重置页面修复补充

用户截图显示账号 A 已登录，但没有新密码输入框。该状态可能是普通会话被恢复，而不是密码恢复流程完成。已增加本地恢复意图标记，避免依赖可能遗漏的 `PASSWORD_RECOVERY` 事件。下一次忘记密码请求成功后，回调会在同一浏览器中直接显示设置新密码页面。

## 2026-12-21 密码重置联调完成

账号 A 真实密码重置已通过。用户确认可以重新设置密码，旧密码失效，新密码可以正常登录。密码未进入聊天、代码、日志或文档。密码重置流程从此前 NOT RUN 更新为 PASS。

## 2026-12-21 双账号 authenticated 联调补充

修正版脚本使用账号 A、B 的普通 authenticated 会话完成 16/16 PASS。账号 A 不能读取或更新账号 B 的 `user_settings`，伪造 `owner_id` 插入返回 `42501`，直接修改 `owner_id` 返回 `42501`。成功更新时 version 从 3 递增到 4，updated_at 自动变化。旧 version 冲突不会改变偏好、version 或 updated_at。测试结束恢复账号 A 的原偏好值。

首次并发插入仍未执行，因为两个专用测试账号均已有记录，不能未经确认删除记录或创建新账号。

## 2026-12-21 V0.1.0 验收准备复核

本轮回归结果：`pnpm typecheck` PASS，`pnpm lint` PASS（保留 2 个既有提示），`pnpm test` 18/18 PASS，`pnpm test:browser` 2/2 PASS，`pnpm build:h5` PASS，`pnpm build:mp-weixin` PASS。

PRD 对 V0.1.0 范围检查通过。当前仍未完成独立浏览器配置文件复测和首次并发插入。首次并发插入需要空 user_settings 账号，不能删除现有 A/B 测试记录，需用户确认新增临时测试账号或其他安全测试方案。


## 2026-12-21 剩余联调用户确认

用户确认独立浏览器配置文件复测 PASS，首次并发插入 PASS。完整 Supabase 灾备恢复仍保留 DEFERRED，等待按分项方案完成备份覆盖核对和隔离恢复验证。

## 2026-12-21 迁移后备份与本机隔离恢复

用户确认迁移前备份不能代表当前 V0.1.0 状态，并批准补充迁移后备份和本机恢复。

- 当前数据库备份目录：`C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\数据库备份\20261221-143416`。
- 备份时云端 PostgreSQL 17.12，`user_settings` 真实数据 3 行，结构和数据归档、清单和 SHA-256 均通过。
- 本机隔离恢复目录：`C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\数据库恢复\restore-20261221-145413`。
- 本机目标为 `127.0.0.1:55258`，恢复到 `foodday_restore` 后已停止临时 PostgreSQL 进程。
- 结构、约束、函数、触发器、RLS、FORCE RLS、列权限、A/B 隔离和双会话 version 冲突测试：PASS。
- 本机合成 `auth.users` 和 `auth.uid()` 只用于数据库外键及权限模拟，不等同于 Auth 账号恢复。
- Auth、Storage 图片对象、SMTP、回调和项目设置仍为 DEFERRED / NOT RUN，完整 Supabase 灾备仍不是 PASS。

V0.1.0 收尾状态

- 真实邮箱注册、验证、登录、退出和密码重置：PASS。
- 真实偏好保存、修改、刷新恢复、A/B 隔离、游客隔离和异常输入：PASS。
- 独立浏览器配置文件复测：用户确认 PASS。
- 两个独立会话首次插入：用户确认 PASS。
- 本地 typecheck、lint、单元测试 18/18、浏览器测试 2/2、H5 构建和微信小程序构建：PASS。Lint 保留既有单词组件名和全局样式提示。
- GitHub 手动上传文件清单和最终交接说明：已整理到 HANDOFF.md，仍需用户手动上传或推送。
- 不进入 V0.2.0，不推送 GitHub。



## 2026-12-21 最终产品体验验收与交付准备

本节是当前最新状态，早期章节中的历史未完成记录保留作审计证据。

- 本地 H5 开发版已启动，地址为 `http://localhost:3000/`。
- 实际检查首页、菜谱、采购、账本和我的页面。
- 50 道菜名、搜索、随机推荐、临时菜单新增和移除已在真实页面检查。
- 游客模式、登录入口、首次偏好表单和空状态提示已在真实页面检查。
- 真实邮箱、偏好云端保存、刷新恢复、账号隔离、RLS、并发、备份和隔离恢复沿用此前用户确认的结果。
- 新增 `docs/V010_FINAL_ACCEPTANCE.md`、`docs/PRODUCT_ACCEPTANCE_GUIDE.md` 和 `docs/GITHUB_MANUAL_UPLOAD.md`。
- 公开仓库安全检查通过，未发现 `.env.local`、数据库密码、Token 或备份进入上传清单。
- 已清理未引用的 `src/App.vue.bak`。
- 已准备仓库外安全上传副本 `FoodDay-GitHub-Upload-v0.1.0`，未推送 GitHub。
- 完整 Supabase 灾备、微信真机及绑定、正式认证网页部署和中国大陆网络矩阵继续 DEFERRED / NOT PASS。
- 不进入 V0.2.0，等待用户完成人工验收和最终交付确认。


## 2026-12-21 V0.1.0 UI/UX 收尾优化状态

- 目标版本仍为 V0.1.0 收尾优化，不进入 V0.2.0。
- 页面视觉和响应式布局已优化，设计规范在 `docs/UI_DESIGN_SYSTEM.md`。
- 优化前后截图和响应式证据在 `docs/V010_UIUX_RESPONSIVE_REPORT.md` 与本地支持资料目录。
- 7 个浏览器模拟视口无横向溢出，手机双列和桌面多列布局通过。
- 本地纯单元与数据库模拟测试 10/10 PASS，H5、微信小程序、Pages 游客构建 PASS。
- 真实 Android/iPhone 测试为 NOT RUN，不能以模拟测试替代。
- 完整 Supabase 灾备、微信真机、正式网页认证部署和中国大陆网络矩阵继续 DEFERRED / NOT PASS。
- `迭代版本\V0.1.0` 尚待生成，历史候选 `迭代版本\V0.1.0-pending-upload-final` 保留不删除。
