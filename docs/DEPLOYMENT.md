# 5. 免费部署与技术验证

## 5.1 零额外费用与平台边界

仅使用 GitHub（公开 `FoodDay` 源码仓库）和现有唯一 Supabase Free 项目。不购买域名、不升级、不启用第三方托管。GitHub Pages 公开项目站适用于非认证静态展示；GitHub 明确不允许 Pages 被用来运营 SaaS，也不应承载密码等敏感交易。因此不能把 FoodDay 登录、注册、密码重置或处理认证回调的应用部署到 Pages。Pages 仅可发布不登录、不收集访客数据的技术演示页。

GitHub Pages 对公开仓库的技术验证可以零托管费用完成，项目 URL 采用 `https://<owner>.github.io/<仓库名>/`（仓库名大小写须一致），不买域名；Pages 对仓库来源和发布内容有公开可见性及用量限制。Actions 工作流仅构建本地测试/静态演示，不得自动运行唯一 Supabase 云项目的迁移、导出或写入。平台政策见 [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)、[What is GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)。

| 环节 | 零成本策略 / 风险 |
| --- | --- |
| Supabase | 仅用既有项目；保留 Auth、DB、Storage、RLS 和同步目标。额度随账户实时核对；不创建第二项目 |
| SMTP | 继续使用既有 QQ SMTP；核对免费发件限制和送达情况，不为预览创建认证账号 |
| GitHub | 公开 `FoodDay` 源码仓；仅 Pages 发布无登录静态演示。仓库或 Pages 公开的内容不放秘密、真实数据、备份、个人图像 |
| 正式网页 | Pages 不承载应用认证/SaaS；当前平台约束下本地开发和本机 Supabase/Auth 联调，不把生产网页登录发布至 Pages |
| 微信 | 完整平台、真机、绑定、主体/类目、备案和域名验证延至 V0.7.0；保留双端构建 |
| 访问 | 只有安全的静态演示可进行 Pages 公开网络验证；演示站可达不等于 Supabase Auth、DB 或 Storage 在大陆可用 |

## 5.2 阶段0验收项目更新

| 编号 | 实际验证任务与通过条件 |
| --- | --- |
| P0-01 | Uni-app + Vue 3 + TypeScript 最小 H5、mp-weixin 构建；双端编译保持回归 |
| P0-02 | 已有唯一项目的 RLS/账号隔离/事务证据保留；私有 Storage 等未测项真实标记 |
| P0-03 | 已有邮箱注册、确认、登录和重置验证保留。邮件回调仅在本机受控验证页测试；不得部署至 Pages |
| P0-04/P0-05 | 微信相关需求不删除，完整真机与平台条件移至 V0.7.0 |
| P0-06 | 本地构建 GitHub Pages 安全演示；若 `owner/foodday` 仓库存在且已授权，可验证 Pages workflow/HTTPS；其部署不承载登录、收集数据或真实后端 |
| P0-07 | 图片本机选择/压缩构建证据保留；远程私有 Storage 权限和大陆可达性未测不得标 PASS |
| P0-08 | 本地合成 PostgreSQL 恢复已由用户接受；真实 Supabase 全量备份与隔离恢复延期至正式上线前强制完成 |

## 5.3 GitHub Pages 安全演示工作流

1. `pnpm build:pages` 生成仅用于 `FoodDay` 项目路径的静态构建：设置与仓库名大小写一致的 `/FoodDay/` base、PWA scope 和资源缓存路径；强制清空 Supabase URL 与 publishable key，不包含本机邮件回调、账号表单、数据库连接配置或测试数据。
2. `.github/workflows/pages.yml` 只在 `main` 更新或手动触发时运行 lint、TypeScript、自动化测试及静态构建，然后发布 `dist/build/h5`。不运行 Supabase CLI 登录、数据库迁移、备份导出，也不读取 `.env.local`。
3. `FoodDay` 仓库须设为 Public 且 Pages 来源设为 GitHub Actions；无须自定义域名。GitHub Pages 可从项目子路径发布，见官方发布说明。任何仓库管理员/所有者设置需由用户完成。
4. 公开 Pages 禁止承载密码输入/登录/重置、真实业务数据及私有文件；不配置 Supabase redirect allowlist 到 Pages。H5 正式认证链路仅本机继续验证，线上回调地址待未来找到符合政策且零成本的托管方案后另行复核。
5. GitHub Pages 部署 PASS 只能说明非敏感静态页面构建和服务可用，不能证明 FoodDay 生产网页已部署，也不能替代 Auth、数据库、图片或中国大陆网络联测。

## 5.4 微信发布流程与零费条件
用户本人注册个人主体小程序并取得AppID，在微信公众平台检查可用服务类目、主体资格、备案、认证和分享能力、费用以及请求/上传/下载域名要求。阶段0使用真实可配置 HTTPS 域名验证Supabase及必要服务端入口；微信服务端交换密钥只在服务端配置。真实域名配置以平台要求为准，通常涉及域名及备案；不能先假设 Supabase 默认域名满足要求。

每阶段进行 mp-weixin 构建冒烟；V0.7进入集中适配。用户使用微信开发者工具导入构建目录（以实际构建结果为准），在开发/体验环境合法测试邮箱和微信登录、绑定、菜谱图片上传下载、分享、同步、库存确认和支付不存在等核心功能。正式上传审核前配置隐私告知及用户数据处理、检查类目/代码包、备案、合法域名、实际费用、好友分享可用性。收费即暂停正式发布，不购买；若平台无法免费符合条件，维持网页端，微信开发/体验仅在平台允许范围内使用。严禁将调试绕过校验作为发布方案。

## 5.5 一个Supabase项目的环境隔离
用户确认只使用一个云项目，不设第二云项目。开发/测试优先本地 Supabase（CLI + 容器，如本机可用）、纯函数与本地夹具；远程验证仅隔离测试账号、测试数据及最小必要变更，禁止直接用真实数据做测试。开发期间在正式用户入驻前执行迁移/测试；上线后测试账号不可访问用户数据，勿清理真实表。不得运行远程 db reset、无条件 truncate/delete、重导seed。自动CI只做本地测试、构建，不自动对唯一云项目执行迁移。

升级前：锁定依赖/迁移版本，使用 Supabase CLI 对已验证的目标进行 schema/data/必要 roles/auth 及存储对象备份；按官方备份恢复指引确认 auth/storage 受管数据导出范围，另安全保存必要配置与身份恢复方案（不把 secrets 放入普通数据包）；对象文件另行备份（来源[6][7]）。默认CLI dump可能不包含数据、auth/storage或对象文件，不能假定一个SQL文件就能完整恢复。将备份放本地私密加密位置，记录日期、范围、校验和与恢复测试结果；使用本地隔离实例验证数据和权限，失败不升级。用户确认后执行已测试的新增迁移；先兼容旧客户端，失败优先前滚修复或依据验证过的恢复步骤恢复，不能随意覆盖真实数据。前端回滚不等于数据库回滚。

用户主动备份：JSON包含schema_version、exported_at、业务ID、菜谱/设置/收藏/任务/采购/库存批次及流水/做饭与成本/分享状态、图片文件或可验证随包恢复的资源清单；只导出本人数据，不导出密码、会话、OpenID等敏感认证材料。建议含嵌入式或随附图片并校验，不仅保存会过期的 URL；完整性必须实测。导入仅经授权账号执行，校验版本/引用/单位/金额/文件型别，预览冲突与新增数量，同ID合并/跳过需用户明确，默认不覆盖未导出的数据且不重建活动分享令牌。CSV导出账本（UTF-8 BOM，日期、分类、金额、成本状态、币种、备注），防公式注入；支持月/年或全部。用户注销提供先备份选项，并按平台隐私要求删除私有记录和对象，不归档到公开仓。

## 5.6 核查来源及待确认

官方规则查阅日期：2026-12-18。

- GitHub Pages limits：<https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits>
- GitHub Pages 功能和项目路径：<https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages>
- GitHub Actions 自定义发布：<https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site>
- Supabase Auth redirect allowlist：<https://supabase.com/docs/guides/auth/redirect-urls>
- Supabase 备份：<https://supabase.com/docs/guides/platform/backups>
- Supabase CLI 备份恢复：<https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore>
- Uni-app 官方文档：<https://uniapp.dcloud.net.cn/>

## 5.7 托管与备份状态 · 2026-12-18

本机仍可用 `pnpm build:h5`、`pnpm preview` 和 `pnpm probe:mail`；邮件测试页只由 localhost 测试服务器提供，禁止把 `prototype/mail.html`、`prototype/mail.js`、本机配置或密码表单加入 Pages 产物。GitHub Pages 安全演示构建命令为 `pnpm build:pages`。用户已完成 GitHub Pages 部署；线上首屏及静态功能经 Chrome 复测 PASS。中国大陆网络仍 NOT RUN。

旧版 `wrangler.jsonc`、Cloudflare/Netlify 托管流程已删除或停用，不再是本项目部署候选。

用户已接受本地 PostgreSQL 合成数据恢复演练。真实 Supabase 完整备份/恢复仍延期到正式上线前；没有云导出授权，不执行导出或云端改动。微信平台完整验证移至 V0.7.0。GitHub Pages 不满足应用认证/SaaS正式发布用途；该限制不阻塞获批后的 V0.1.0 本地功能开发，但正式网页登录部署方案仍需后续解决。


### 线上部署复验（2026-12-18）
用户确认静态演示已部署。HTTPS 首屏、刷新后草稿回读、合成 PNG 选择/读取和 Service Worker 离线刷新均经独立 Chrome 验证通过。发现并修复仓库名 FoodDay 与旧小写资源路径不一致导致的 404。修正后的 /FoodDay/ 已上线；大陆网络和 Supabase Auth 回调仍未验证。

## 5.8 当前生效的 V0.1.0 GitHub Pages 方案 · 2026-12-21

本节是当前部署决策，覆盖早期“仅阶段 0 技术验证页”的历史描述。GitHub Pages 默认展示 V0.1.0 正式产品界面的游客体验版，入口为 `src/pages/Index.vue`。阶段 0 技术验证页 `src/pages/Preview.vue` 和相关测试代码继续保留，但不进入 Pages 默认首页。

Pages 允许的功能包括首页、菜谱、采购准备、账本空状态、我的页面、50 道菜名、搜索、随机推荐、临时菜单新增和移除、游客偏好、本机保存恢复以及手机和桌面响应式布局。采购和账本仍保留真实空状态，不生成假食材、假金额或假库存。

Pages 明确关闭真实邮箱注册、登录、密码重置、Supabase Auth、数据库读写、Storage 请求和跨设备同步。构建通过 `VITE_FOODDAY_PAGES_DEMO=1` 使 Supabase 客户端不创建，并清空构建时 Supabase 配置。正式本地 H5 不设置该开关，继续使用现有本机公开配置和已验证的真实账号功能。

`pnpm build:pages` 直接构建正式页面，不临时改写 `src/pages.json`。构建失败时不会留下阶段 0 页面入口。产物使用 `/FoodDay/` base、PWA scope、`.nojekyll` 和 `foodday-v010-pages-*` 缓存版本。Service Worker 会清理旧的 `foodday-p0-*` 缓存，避免用户继续看到旧版技术验证页。

Pages 构建验收已通过。静态浏览器测试覆盖 320、390、430 和 1280 宽度，验证游客首页、导航、菜名搜索、临时菜单、偏好保存及刷新恢复，并确认没有向 `*.supabase.co` 发起请求。真实认证仍只在本地 H5 验收，Pages 不承担正式认证部署。

## 目录整理后的部署隔离

GitHub Pages 只从源码构建 `dist/build/h5`。`迭代版本` 与 `本地支持资料` 不参与构建，也不会被发布。Pages 构建脚本会在完成后检查输出目录中不存在本地资料、版本快照、`.env.local`、`node_modules` 和测试结果。

## 2026-12-21 UI/UX 收尾后的 Pages 验证

GitHub Pages 仍使用无认证游客体验模式。优化后的 `Index.vue` 由 Pages 构建直接作为正式游客首页，`Preview.vue` 技术验证页继续保留。Pages 构建不注入真实 Supabase 配置，不发起 Auth 或数据库请求。

本地 Pages 构建、私密路径扫描、游客搜索和本地偏好保存回归已通过。GitHub 线上页面需要用户手动更新上传副本后再验收，当前没有执行远程推送。

## Pages 样式退化后的重新验收步骤

1. 重新上传唯一目录 `C:\Users\EDY\Documents\APP\FoodDay\迭代版本\V0.1.0` 内的全部文件。
2. 确认 GitHub Actions 使用最新提交并完成 `Deploy FoodDay V0.1.0 guest demo`。
3. 打开 Pages 地址后按 `Ctrl+Shift+R` 强制刷新。
4. 如果仍然显示旧样式，在 Chrome 开发者工具的 Application 页面中停止并删除 FoodDay 的 Service Worker，再清理该站点的 Cache Storage。
5. 重新打开 Pages 地址，检查主按钮是否显示绿色背景和“开始点菜”文字，桌面导航是否在左侧。
6. 不要把 `dist`、`node_modules`、`.env.local` 或本地支持资料上传到仓库。
