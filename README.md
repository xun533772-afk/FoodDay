# FoodDay 饭饭日记｜开发交接包

需求基线：V1.0.0；确认日期：2026-12-17；状态：五轮需求已确认；阶段 0 GitHub Pages 无认证静态演示已部署并通过线上功能复测；阶段 0已由用户批准；V0.1.0 正在本地开发。微信真机验证延期至 V0.7.0；真实云完整备份恢复为正式上线前门槛。

## 使用方式
1. 在 GitHub 创建公开仓库 foodday，或在本地初始化同名项目。将本包中的 AGENTS.md 和 docs/ 放到仓库根目录；本 README 可作为初始说明。
2. 将 docs/PRD.md 和 docs/BUSINESS_RULES.md 作为功能及计算规则的基线。技术实现、表结构可以优化，但不得擅自改变确认的业务行为。
3. 让 Codex 首先阅读 AGENTS.md 和 docs/ 中的全部文件，仅执行 docs/TASKS.md 的阶段 0；不要一次开发所有版本。
4. 记录验证结果。通过对应发布门槛后才推进；每个阶段独立验收，正式数据库变更及发布需用户确认。
5. 不上传凭证、真实数据、备份或个人信息。真实生产数据使用唯一的 Supabase 云项目；开发测试优先使用本地模拟/本地 Supabase 和独立测试账号，不创建第二个云项目。

## 文件索引
| 文件 | 用途 |
| --- | --- |
| AGENTS.md | Codex 长期执行规范及禁止事项 |
| docs/PRD.md | 产品、页面、功能边界和50道初始菜谱 |
| docs/BUSINESS_RULES.md | 核心业务规则、计算、异常与撤销 |
| docs/ARCHITECTURE.md | 跨端架构、认证、安全及同步 |
| docs/DATABASE.md | 候选数据模型、约束、事务和迁移 |
| docs/DEPLOYMENT.md | 零成本技术验证、部署及备份 |
| docs/TASKS.md | 版本路线、任务、阶段交付及发布门槛 |
| docs/TESTING.md | 测试矩阵、验收标准与测试数据 |
| CHANGELOG.md | 初始版本记录 |

## 可复制给 Codex 的启动指令
请在 foodday 仓库内读取 AGENTS.md、README.md 与 docs 下全部 Markdown 文档。以 2026-12-17 的 V1.0.0 基线为准。先列出阶段 0 的环境、前置权限、验证步骤和阻塞事项，仅建立最小技术验证项目及报告，不开发完整产品，不创建第二个 Supabase 云项目，不购买服务或直接操作生产数据。完成本阶段测试并提供可复现证据、已验证/未验证/阻塞状态及下一步建议，等待我确认后进入 V0.1.0。此后每次只实现获准阶段；保留既有历史数据并更新文档和 CHANGELOG。

## 阶段 0 本地入口

先读 [技术验证报告](docs/TECH_VALIDATION.md)。Node 24.24.0、pnpm 11.25.0。当前为技术实验工程，无真实业务、无云端迁移。无需凭证即可复现本地测试。

```powershell
pnpm install --frozen-lockfile --ignore-scripts
pnpm lint
pnpm typecheck
pnpm test
pnpm build:h5
pnpm build:mp-weixin
pnpm test:browser
pnpm preview
```

浏览器测试默认使用已安装的 Chrome。微信开发工具导入 `dist/build/mp-weixin`，保留合法域名校验。H5 产物位于 `dist/build/h5`。可选的 `.env.local` 仅允许唯一项目的 URL 和 publishable key。`prototype/` 仅限测试，不部署。待用户确认后才进入后续阶段。

可选的构建检查可在 PowerShell 设置 `$env:FOODDAY_BUNDLE_PROBE='1'` 后执行上述双端构建，统计 Rollup 模块路径。结束后设置 `$env:FOODDAY_BUNDLE_PROBE=$null`。范围和结果见技术验证报告。

执行 `node --test tests/supabase-live.mjs` 可只读验证已配置项目的公开接口。真实 H5 联调开关与结果见报告。

阶段 0 邮件实验独立于应用。`pnpm probe:mail` 仅在本机启动认证测试页，不得部署至 GitHub Pages。`pnpm test:mail` 使用隔离模拟响应，`pnpm probe:mail` 在本机启动验证页。注册和重置按钮会向唯一云项目提交真实请求。操作前请阅读 [邮件验证说明](docs/TECH_VALIDATION.md)。

本机验证页默认显示「登录」。选择「忘记密码」后填写测试邮箱，点击「发送重置邮件」。在同一浏览器打开最新重置链接，在新页面点击「更新密码」。设置新密码期间请勿刷新。

阶段 0 后续验证与大陆网络矩阵见 [预览指南](docs/PHASE0_PREVIEW_GUIDE.md)。GitHub Pages 仅用于无认证安全演示，`pnpm build:pages` 不包含 Supabase 配置及邮件认证页；线上静态演示已部署。本轮生产项目临时探测已通过真实双账号 RLS 与事务回滚，测试行及临时对象已清理，管理端独立确认表和函数不存在、策略为 0。无需重跑；复现前先看[云端验证操作顺序](docs/TECH_VALIDATION.md#云端验证操作顺序)和[只读预检](prototype/cloud-preflight.sql)。双账号页默认关闭，只在初始化成功后启用。

阶段 0 的 P0-08 已完成 Windows 本地 PostgreSQL 合成数据加密恢复。参见[本地环境、免费安装及分项恢复手册](docs/PHASE0_RECOVERY.md)。未执行云备份，完整 Supabase 云备份恢复延期到正式上线前；Docker/WSL 不作为 V0.1.0 前置。

## V0.1.0 最终产品验收入口

本地 H5 开发版可用以下命令启动。

```powershell
pnpm dev:h5
```

浏览器访问 `http://localhost:3000/`。产品体验验收步骤见 [人工验收指南](docs/PRODUCT_ACCEPTANCE_GUIDE.md)，范围和结果见 [V0.1.0 最终验收报告](docs/V010_FINAL_ACCEPTANCE.md)，GitHub 网页上传步骤见 [GitHub 手动交付指南](docs/GITHUB_MANUAL_UPLOAD.md)。

V0.1.0 当前提供游客模式、50 道确认菜名、搜索、随机推荐、临时菜单、邮箱账号入口、首次偏好表单和 user_settings 云端同步。采购和账本保持明确空状态，完整菜谱资料、库存、真实采购计算和账本流水属于后续版本。

当前截图只保存在本机临时目录，不上传公开仓库。GitHub Pages 继续是无认证静态安全演示，不能作为真实账号认证部署方案。

## V0.1.0 GitHub Pages 游客体验版

当前 GitHub Pages 构建默认使用正式产品入口 `src/pages/Index.vue`，不会把阶段 0 的 `Preview.vue` 作为首页。Pages 只开放游客体验、本机菜单、本机偏好保存、50 道菜名、搜索、随机推荐、临时菜单和响应式页面。

Pages 构建不会注入 Supabase URL、publishable key 或其他认证配置，也不会发起 Supabase Auth、数据库或 Storage 请求。页面会显示账号登录和云端同步暂未开放的提示。本地正式 H5 仍保留真实邮箱认证和云端同步能力。

生成 Pages 上传产物时运行 `pnpm build:pages`。构建产物使用 `/FoodDay/` 子路径、版本化 Service Worker 缓存和 `.nojekyll`。用户重新上传后需强制刷新一次，必要时在浏览器站点设置中删除旧的 FoodDay Service Worker 和缓存。

## V0.1.0 迭代上传包位置

当前可上传版本已整理到：

$marker

该文件夹内部已经包含仓库根目录需要的 .github、src、	ests、	ools、docs、package.json 和 pnpm-lock.yaml。上传时进入 V0.1.0，选择其中的全部内容上传到 GitHub 仓库根目录。不要把 V0.1.0 文件夹本身再套在仓库的 FoodDay 文件夹下面。

迭代版本 已加入本地 .gitignore，不会被误带进项目根目录的公开仓库提交。

## 2026-12-21 本地目录统一整理

项目新增本地文件管理规范，详见 `docs/LOCAL_FILE_MANAGEMENT.md`。当前已建立 `本地支持资料` 及其数据库备份、数据库恢复、开发工具、测试报告、产品截图和临时资料目录。旧的 `FoodDay-GitHub-Upload-v0.1.0`、`FoodDay-Recovery` 和 `FoodDay-Tools` 均保留，已复制并校验到新目录，未执行删除。

`tools/backup-supabase.ps1` 和 `tools/check-supabase-connection.ps1` 在未传入路径时使用项目根目录下的本地支持资料路径。`tools/restore-public-backup.ps1` 将恢复目标限制在 `本地支持资料\数据库恢复`。`tools/create-github-upload-snapshot.ps1` 用于生成不覆盖历史版本的安全上传副本。

## V0.1.0 UI/UX 收尾优化

本版本最后一轮优化集中在页面布局和响应式体验。设计规范见 `docs/UI_DESIGN_SYSTEM.md`，测试报告见 `docs/V010_UIUX_RESPONSIVE_REPORT.md`。本轮没有改变账号、数据库、云端同步、Pages 无认证模式或后续版本范围。

- 浏览器模拟视口：360×800、390×844、430×932、768×1024、1280×800、1440×900、1920×1080 均无横向溢出。
- 真实手机 Android/iPhone：NOT RUN，等待实体设备验收。
- H5、微信小程序和 Pages 游客构建：PASS。
- GitHub 未推送，版本仍等待用户最终体验验收。
