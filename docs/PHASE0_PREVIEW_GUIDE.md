# FoodDay 阶段 0 本地运行与 GitHub Pages 安全演示

日期：2026-12-18。仅使用 GitHub 与既有唯一 Supabase 项目，不使用额外托管平台、不购买域名、不新建云项目。

## 平台边界与用途

GitHub Pages 的免费公开仓库可发布项目静态页，并提供 `https://<owner>.github.io/FoodDay/` 项目地址。GitHub 明确说明 Pages 不可用于商业 SaaS，也不应用于密码等敏感交易。因此 FoodDay 登录、邮箱确认/重置处理、业务数据页面均不得部署到 Pages。本文的 Pages 构建用于安全、无认证、仅在本机处理测试输入的技术展示。它不是生产 FoodDay，也不能验证 Supabase 登录或大陆业务网络可用性。GitHub 访问者 IP 会为安全目的记录，报告需披露这一点。

## 本地认证验证

本机邮件页只由 `pnpm probe:mail` 在 `127.0.0.1:3000` 监听。用户手动操作已有受控测试账号，验证收信、回调、重置及新旧密码；不得把页面复制到公开站点，不得把密码、验证码、邮件链接发送至聊天。Supabase Site URL 和 redirect allowlist 暂不修改。Supabase 要求 redirect 参数匹配 allowlist；上线若有合规托管再用精确 HTTPS URL 复核，当前没有可用的生产网页登录回调主机。

## 构建及本地验证

```powershell
$env:pnpm_config_verify_deps_before_run='false'
pnpm lint
pnpm typecheck
pnpm test
pnpm test:browser
pnpm test:mail
pnpm build:h5
pnpm build:mp-weixin
pnpm build:pages
```

普通 H5 构建使用 `/`；Pages 构建只用于仓库名 `FoodDay`，按 `/FoodDay/` 生成脚本、图标、manifest 和 Service Worker 路径。Pages 构建会强制清空公开 Supabase 配置，并且不复制本机邮件页。发布前检查 `dist/build/h5` 文件列表，确认没有 `.env.local`、源码映射、JWT、服务密钥、连接串、邮箱回调/密码页、业务数据、备份或图片。

## GitHub Actions Pages

仓库内 `.github/workflows/pages.yml` 仅执行本地 lint、类型、测试和无凭证 Pages 构建。须将公开 `FoodDay` 仓库的 Pages 发布源由管理员设为 GitHub Actions。Workflow 不运行云迁移、导出或写操作。用户已部署 GitHub Pages；独立 Chrome 复测首屏、草稿、合成图片及离线缓存均通过。大陆网络仍 NOT RUN。

在线部署完成后，可用电脑和大陆手机对安全演示首页及静态资源进行冷启动、刷新、离线缓存测试，记录地区/运营商/设备/时间/状态/耗时。不要在演示站提交个人信息。静态首页成功不表示 Supabase Auth、数据库和私有图片在中国大陆可达。

## 状态

GitHub Pages 平台用途和安全限制已核对；本地构建与线上静态演示复测均通过。真实网页认证部署被 Pages 政策阻止，保留本地运行，且不阻塞获批后的 V0.1.0 本地功能开发。备份、微信节点见 [TECH_VALIDATION](TECH_VALIDATION.md)。


## 线上复测记录（2026-12-18）
用户截图确认演示页已显示。线上 HTTPS 首屏、草稿刷新回读、合成 PNG 读取、Service Worker 离线刷新 PASS。仓库路径大小写错误已在构建配置修正；修正版已上线。中国大陆网络测试仍需用户在无代理家庭 Wi-Fi 和蜂窝网络下完成。


大陆网络测试请分别在无代理家庭 Wi-Fi 和手机蜂窝网络下用新的隐私窗口打开 /FoodDay/，记录首屏耗时、刷新和草稿回读结果。联网缓存完成后断网刷新。只使用合成内容，无需提供 IP、账号或个人图片。
