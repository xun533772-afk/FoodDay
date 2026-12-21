# FoodDay GitHub 手动交付指南

## 当前仓库状态

当前本地仓库还没有提交。由于没有基线提交，Git 暂时不能自动区分“新增文件”和“修改文件”。本指南按 V0.1.0 公开上传包整理，上传和推送必须由用户手动完成。

## 允许上传的文件

- `AGENTS.md`
- `README.md`
- `CHANGELOG.md`
- `HANDOFF.md`
- `.gitignore`
- `.env.example`
- `.node-version`
- `package.json`
- `pnpm-lock.yaml`
- `pnpm-workspace.yaml`
- `tsconfig.json`
- `vite.config.ts`
- `biome.json`
- `index.html`
- `.github/workflows/pages.yml`
- `src/`
- `tests/`
- `tools/`
- `prototype/`
- `migrations/`
- `docs/`

## 不能上传的文件

- `.env.local` 和任何实际环境变量文件
- 数据库密码、Service Role Key、SMTP 凭据、微信密钥和 Token
- `node_modules/`
- `dist/`
- `.pnpm-store/`
- `.tmp/`
- `test-results/`
- `FoodDay-Recovery/`
- 任何 `.dump`、`.backup`、`.pgdump`、`.sql.gz`、`.tar` 或恢复目录
- 真实用户数据、Auth 导出、Storage 图片对象、私密日志和未脱敏截图

`.gitignore` 已经排除以上主要路径。上传前仍需在 GitHub 网页的待上传列表中人工复核。

## 网页上传步骤

1. 登录 GitHub，打开公开仓库 `foodday`。
2. 选择 `Add file`，再选择 `Upload files`。
3. 从项目目录拖入允许上传的文件夹和文件。
4. Windows 资源管理器按 `Ctrl+Shift+.` 显示隐藏文件，确认不要把 `.env.local` 拖进去。
5. `.github/workflows` 如果网页上传无法保持目录层级，先在 GitHub 网页创建 `.github`，再创建 `workflows`，最后上传 `pages.yml`。
6. 在提交区域填写清楚的说明，例如 `prepare v0.1.0 delivery`。
7. 先选择当前分支或用户指定的开发分支，不要直接创建正式发布标签。
8. 提交前检查文件列表，确认没有备份、恢复目录、密码或 Token。

本指南不会代替用户点击提交。当前任务没有执行提交、合并或推送。

## Actions 工作流检查

工作流文件是 `.github/workflows/pages.yml`。它只构建无认证安全演示。

- 使用 Node 24.24.0 和 pnpm 11.25.0。
- 执行 lint、TypeScript 检查和自动化测试。
- 调用 `pnpm build:pages`。
- 不注入 Supabase URL、publishable key、数据库密码或 Service Role Key。
- 不构建真实认证网页。

如果 Actions 失败，先展开失败步骤，记录具体命令和错误，再在本地使用相同版本复现。不要把秘密写入日志。依赖安装失败时先检查锁文件和 Node/pnpm 版本，不要随意升级依赖。

## GitHub Pages 检查

1. 打开仓库的 `Settings`。
2. 进入 `Pages`。
3. 将来源设为 GitHub Actions。
4. 等待 `pages.yml` 完成。
5. 打开 Actions 产生的 Pages 地址。
6. 确认页面只显示无认证静态演示。
7. 确认页面没有登录、注册、密码重置、Supabase 配置或真实用户数据。

GitHub Pages 不作为 V0.1.0 真实账号认证部署方案。真实认证继续使用本地 H5 和现有 Supabase 项目进行联调。

## v0.1.0 标签

只有在人工验收完成并得到用户单独确认后创建标签。

网页操作方式如下。

1. 打开仓库的 `Releases`。
2. 选择 `Draft a new release`。
3. 新建标签 `v0.1.0`。
4. 目标分支选择已经人工验收的分支。
5. 标题填写 `FoodDay v0.1.0`。
6. 在说明中引用 `docs/V010_FINAL_ACCEPTANCE.md` 和 `HANDOFF.md`。
7. 发布前再次检查延期事项没有写成 PASS。
8. 只有用户明确批准后才点击发布。

## 部署失败处理

- 先确认失败发生在代码检查、H5 构建、Pages 构建还是 Pages 发布。
- 检查 Actions 使用的 Node 和 pnpm 版本是否与本地一致。
- 检查仓库中是否误上传 `.env.local` 或构建产物。
- 检查 `dist/build/h5` 是否由 `pnpm build:pages` 生成。
- 修复后本地运行 `pnpm typecheck`、`pnpm lint`、`pnpm test` 和 `pnpm build:pages`。
- 仍失败时保留日志，禁止通过关闭安全检查或上传秘密来绕过失败。

## 当前 Pages 上传包的额外检查

本次更新后的 Pages 目标是 V0.1.0 游客体验版。上传后首页应显示正式 FoodDay 界面和“FoodDay V0.1.0 · 游客体验版”，不应显示阶段 0 技术验证页。

重新上传前确认以下文件已经更新。

- `tools/build-pages.mjs`
- `tools/pwa.mjs`
- `tools/worker.js`
- `src/services/supabase.ts`
- `src/stores.ts`
- `src/pages/Index.vue`
- `vite.config.ts`
- `tests/browser.mjs`
- `.github/workflows/pages.yml`
- `src/manifest.json`
- `index.html`
- 本次更新的文档文件

线上验收时检查首页、菜谱搜索“鸡丁”、随机推荐、临时菜单、我的页面游客偏好保存和刷新恢复。确认页面没有邮箱登录按钮，没有 Supabase 请求，没有旧阶段 0 文案。若看到旧页面，先强制刷新，再删除该站点的 Service Worker 和缓存后重新打开 `/FoodDay/`。

## V0.1.0 迭代上传包位置

当前可上传版本已整理到：

$marker

该文件夹内部已经包含仓库根目录需要的 .github、src、	ests、	ools、docs、package.json 和 pnpm-lock.yaml。上传时进入 V0.1.0，选择其中的全部内容上传到 GitHub 仓库根目录。不要把 V0.1.0 文件夹本身再套在仓库的 FoodDay 文件夹下面。

迭代版本 已加入本地 .gitignore，不会被误带进项目根目录的公开仓库提交。

## 本地文件整理说明

公开仓库手动上传时只从 `迭代版本\Vx.y.z` 进入并选择代码快照内容。`本地支持资料`、数据库备份、恢复目录、真实数据和工具目录不得上传。`.gitignore` 只保护 Git 操作，不能替代 GitHub 网页上传前的人工清单检查。

## 2026-12-21 V0.1.0 UI 优化上传说明

本轮最终上传副本位于项目根目录外的本地管理目录：

`C:\Users\EDY\Documents\APP\FoodDay\迭代版本\V0.1.0`

该目录是唯一的当前 V0.1.0 上传候选目录。上传前请进入该目录，选择其中全部内容上传到 GitHub 仓库根目录，不要把 `V0.1.0` 文件夹再次套入仓库。

历史候选 `迭代版本\V0.1.0-pending-upload-final` 仍保留作为回退记录。本轮没有删除旧目录、提交、合并、推送或创建标签。
