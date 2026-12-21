# FoodDay V0.1.0 当前交接说明

更新时间：2026-12-21

## 当前状态

FoodDay 已进入 V0.1.0 最终产品体验验收和版本交付准备阶段。本地 H5 已启动，访问地址为 `http://localhost:3000/`。当前分支为 `codex/feature-v010`，仓库还没有提交。

本轮没有推送、合并或创建标签，没有修改正式 Supabase 数据库、Auth 配置或 Storage 配置，没有增加费用，也没有进入 V0.2.0。

## V0.1.0 已完成

- Uni-app、Vue 3、TypeScript、Pinia、Supabase 客户端架构。
- H5 和微信小程序构建通过。
- 游客首页、菜谱、采购准备、账本空状态和我的页面。
- 50 道确认菜名、搜索、随机推荐和临时菜单新增与移除。
- 真实邮箱注册、验证、登录、退出、密码重置和新旧密码失效。
- 首次偏好表单、偏好保存、修改、读取和刷新恢复。
- 真实账号 A/B 隔离、游客与账号隔离、匿名访问拒绝和伪造 owner_id 越权拒绝。
- version 递增、updated_at 自动变化、失败更新保护和并发冲突处理。
- 两个独立会话首次插入和独立浏览器配置文件复测，结果由用户确认通过。
- `user_settings` 云端迁移、迁移后 public schema 备份、本机 public schema 隔离恢复和相关验证。
- 手机端和桌面端响应式检查，奶油白和柔和绿色视觉基线。
- GitHub Pages 无认证静态演示构建方案。

## 质量检查结果

- `pnpm typecheck` 通过。
- `pnpm lint` 通过。保留 Index 和 Preview 的单词组件名提示，以及 Index 全局样式提示。
- `pnpm test` 通过，18/18。
- `pnpm test:browser` 通过，2/2，覆盖 320、390、430 和 1280 宽度。
- `pnpm build:h5` 通过。
- `pnpm build:mp-weixin` 通过。

首次受限沙箱执行 pnpm 时遇到依赖目录保护，设置 `CI=true` 后检查和测试正常运行。构建第一次受到沙箱路径读取限制，使用本机受控权限重跑后 H5 和微信小程序均通过。

## 真实运行页面

本地 H5 地址为 `http://localhost:3000/`。

实际截图保存在仓库外临时目录 `foodday-preview-v010`，不上传 GitHub。桌面截图使用被 `.gitignore` 排除的 `test-results/p0.png`。截图不包含密码、Token、数据库连接信息或真实业务数据。

## 数据库和恢复状态

迁移后备份目录仍为用户电脑上的 `FoodDay-Recovery` 私密目录。迁移后 public schema 备份、归档可读性、SHA-256 和本机隔离恢复已通过。

完整 Supabase 灾备仍为 DEFERRED / NOT PASS。Auth 账号、Storage 图片对象、SMTP、回调地址和项目级设置没有被本机 public schema 恢复覆盖。微信真机登录、绑定、主体资质、合法域名和中国大陆网络矩阵也继续延期。

## 当前产品边界

采购和账本页面保留真实空状态和明确的 V0.2.0 提示。没有生成假菜谱配方、假采购数量、假库存、假金额或虚假图片。

完整菜谱资料、食材计算、库存、采购流水、账本、历史、收藏、私有图片和分享属于后续范围。V0.2.0 尚未开始。

## 人工验收和 GitHub 交付

- 人工验收指南位于 `docs/PRODUCT_ACCEPTANCE_GUIDE.md`。
- 最终验收报告位于 `docs/V010_FINAL_ACCEPTANCE.md`。
- GitHub 手动交付指南位于 `docs/GITHUB_MANUAL_UPLOAD.md`。
- 公开上传前必须排除 `.env.local`、备份、恢复目录、日志、测试截图、真实用户数据和所有私密凭据。
- 用户必须单独确认后，才可以手动提交、推送、创建 `v0.1.0` 标签或发布 Pages。

## 新会话接管方式

1. 进入 `C:\Users\EDY\Documents\APP\FoodDay`。
2. 先阅读 `AGENTS.md`、`README.md` 和 `docs/` 下的全部基线文档。
3. 阅读本文件、`docs/V010_FINAL_ACCEPTANCE.md`、`docs/PRODUCT_ACCEPTANCE_GUIDE.md` 和 `docs/GITHUB_MANUAL_UPLOAD.md`。
4. 检查 `git status`。当前仓库未提交，不要假设存在远程同步状态。
5. 保持唯一 Supabase 项目、零额外费用、无 Docker Desktop、无 WSL 2 和不上传秘密的约束。
6. 除非用户明确批准，不重复云端迁移、恢复、数据删除、GitHub 推送或 V0.2.0 开发。

## 本轮额外修复

`tools/build-pages.mjs` 曾在构建失败时留下临时的阶段 0 页面入口。本轮已改为无论成功或失败都恢复 `src/pages.json`，并验证正式入口仍为 `pages/Index`。这项修复只影响本地构建清理，不修改云端数据。

## 2026-12-21 GitHub Pages 游客体验版调整

本轮已完成 Pages 展示目标调整。`tools/build-pages.mjs` 不再临时改写应用入口，GitHub Pages 直接构建正式 `Index.vue`。`Preview.vue` 仍作为阶段 0 技术验证页保留。

Pages 仅开放游客体验和本机数据保存，页面显示“FoodDay V0.1.0 · 游客体验版”，并提示账号登录和云端同步将在正式网页认证方案完成后开放。Pages 构建不会创建 Supabase client，也不会向 Supabase 发起请求。本地正式 H5 的真实邮箱认证和云端同步不受影响。

本轮本地证据包括 typecheck、lint、18/18 自动化测试、Pages 游客浏览器测试 2/2、H5 构建和 mp-weixin 构建。Pages 线上重新部署、GitHub Actions 运行和用户人工验收仍待用户手动完成。没有执行提交、推送或发布。

重新上传文件重点包括 `tools/build-pages.mjs`、`tools/pwa.mjs`、`tools/worker.js`、`src/services/supabase.ts`、`src/stores.ts`、`src/pages/Index.vue`、`vite.config.ts`、`tests/browser.mjs`、`.github/workflows/pages.yml`、`src/manifest.json`、`index.html` 以及本轮更新的文档。不要上传 `.env.local`、`dist`、`test-results`、备份、恢复目录、日志、密码、Token 或真实用户数据。

## V0.1.0 迭代上传包位置

当前可上传版本已整理到：

$marker

该文件夹内部已经包含仓库根目录需要的 .github、src、	ests、	ools、docs、package.json 和 pnpm-lock.yaml。上传时进入 V0.1.0，选择其中的全部内容上传到 GitHub 仓库根目录。不要把 V0.1.0 文件夹本身再套在仓库的 FoodDay 文件夹下面。

迭代版本 已加入本地 .gitignore，不会被误带进项目根目录的公开仓库提交。

## 2026-12-21 目录整理交接

本轮已在项目根目录建立 `迭代版本` 和 `本地支持资料`。原始目录没有删除。旧 GitHub 上传副本已复制到 `本地支持资料\临时资料\旧上传副本`，备份已按日期复制到 `本地支持资料\数据库备份`，恢复环境已复制到 `本地支持资料\数据库恢复`，PostgreSQL 工具已复制到 `本地支持资料\开发工具\PostgreSQL`。

复制结果与旧目录一致。旧上传副本为 140 个文件和 1,088,764 bytes。FoodDay-Recovery 为 8,698 个文件和 339,549,934 bytes。FoodDay-Tools 为 68 个文件和 76,642,052 bytes。复制根目录 ACL 已核对匹配。完整记录位于 `本地支持资料\临时资料\目录迁移校验\目录迁移校验.json`。

未删除的旧目录包括 `C:\Users\EDY\Documents\FoodDay-GitHub-Upload-v0.1.0`、`C:\Users\EDY\Documents\FoodDay-Recovery` 和 `C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\开发工具\PostgreSQL\FoodDay-Tools`。没有执行 Git 提交、推送、标签创建或 Supabase 操作。


## 目录整理后的验证记录

- `pnpm lint` 通过，保留原有 2 条单词组件名提示和 1 条全局样式提示。
- `pnpm typecheck` 通过。
- `pnpm test` 通过，18/18。
- `pnpm build:h5` 通过，执行了 PWA 生成。
- `pnpm build:mp-weixin` 通过。
- `pnpm build:pages` 通过，Pages 私密路径扫描通过。
- 由于数据库备份和恢复目录使用严格 ACL，普通 Codex 沙箱无权读取其文件，沙箱下直接运行 H5 会出现目录访问错误。使用保留 ACL 的本机提升权限执行后构建通过。数据库文件未授予 `CodexSandboxUsers` 读取权限。

## 本轮 UI/UX 收尾优化

- 仅修改 `src/pages/Index.vue` 的页面视觉和响应式样式。
- 新增 `docs/UI_DESIGN_SYSTEM.md`，记录颜色、字号、间距、圆角、按钮、导航、空状态和断点规则。
- 新增 `docs/V010_UIUX_RESPONSIVE_REPORT.md`，记录实际截图和七种模拟视口测试。
- 真实手机测试状态为 NOT RUN，不能将浏览器模拟测试当作真实设备验收。
- 本轮未修改 Supabase、Auth、云同步、Pages 游客模式或版本业务范围。
- 当前仍未提交、合并、打标签或推送 GitHub。

## GitHub Pages 样式退化修复记录

线上截图中的样式退化已定位为发布构建的 Vue 组件作用域问题。`Index.vue` 里的 `:root` 设计变量在编译后无法匹配真正的根元素，导致主题变量、按钮颜色和桌面导航定位失效。已改为由 `.app-shell` 提供变量，并明确桌面导航 `right: auto`。

修复后的本地 Pages 静态构建已在 360、390、768、1280、1440、1920 六种视口实际打开检查。线上页面仍需用户重新上传 `迭代版本\V0.1.0` 内容并等待 GitHub Actions 完成。
