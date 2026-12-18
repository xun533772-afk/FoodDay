# FoodDay GitHub 上传包

此文件夹是从本地 FoodDay 阶段 0工程生成的公开仓库候选副本。

## 上传范围

- Uni-app、Vue 3、TypeScript 最小技术验证源码
- GitHub Pages 安全静态演示工作流
- 本地测试、浏览器测试及恢复演练脚本
- `prototype/` 阶段 0测试源码和合成夹具
- 产品、业务规则、架构、数据库、部署、测试和阶段 0验证文档
- 不含真实 Supabase 密钥、账号、业务数据、用户图片或备份

`prototype/` 只作为源码和测试依赖上传。`pnpm build:pages` 只生成并上传 `dist/build/h5`，不会把 `prototype/`、邮箱认证测试页或云端探测页面发布到 GitHub Pages。

## 明确排除

- `.env.local`
- `node_modules/`、`dist/`、`.pnpm-store/`、`.tmp/`、`test-results/`
- 数据库转储、加密备份、恢复归档、日志和私密截图
- Cloudflare、Netlify、Wrangler 专用配置

## 上传前检查

1. 在 GitHub 创建公开仓库 `foodday`，仅上传本文件夹内容。
2. 上传前再次确认 `.env.example` 只有占位符。
3. 不复制项目原目录中的 `.env.local` 或任何备份文件。
4. 首次上传只创建提交，不执行正式部署。GitHub Pages 仅用于无认证安全静态演示。
5. 阅读 `AGENTS.md`、`README.md` 和 `docs/` 全部文档后，再决定是否启用 Pages。

生成日期：2026-12-18
