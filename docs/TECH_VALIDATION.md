# 饭饭日记 FoodDay · 阶段 0 技术验证报告

2026-12-21（上海时间，最新验收口径）｜基线 V1.0.0｜本地 `feature/phase-0`｜P0-01 至 P0-08｜涉及 F01、F11、F12、F13

**阶段 0基础验证已完成，V0.1.0 真实账号联调和本机 public schema 隔离恢复已完成。user_settings 云端迁移及结构权限验证已通过，完整 Supabase 灾备仍保留为正式上线前门槛。** GitHub Pages 仅适用于无认证静态演示，不适用于 FoodDay 登录/邮件密码回调或 SaaS 正式服务。Pages 无认证静态演示已由用户部署；HTTPS 首屏、草稿刷新回读、合成图片选择及离线刷新均通过线上复测。中国大陆无代理网络和认证回调未验证；该部署限制不阻塞获批后的 V0.1.0 本地开发。真实 Supabase 完整备份延期至正式上线前；微信真机、绑定、资质及合法域名验证延期至 V0.7.0。

本次新增费用 0 元。仅使用用户指定的一个既有 Supabase 项目。自动化公开接口探测只读；经批准的双账号实测由用户在本机触发，写入仅限本次专用探测表。用户自行保存 QQ SMTP 配置，通过本机验证页创建 Auth 测试账号、收取注册邮件、确认邮箱、登录并重置测试密码。用户此前说明尚无正式业务数据；本轮提供的控制台截图显示 Free 套餐且本账期未超额。用户已自行部署 GitHub Pages，未购买或开通付费服务。未实现业务页面、正式账号系统、正式迁移或菜谱种子。

## 1. 最新验收结果（2026-12-18）

状态定义：PASS=有可复核证据；ACCEPTED=用户接受本地演练结果；DEFERRED=按用户决策延期且仍未验证；BLOCKED=需外部权限/实测；NOT RUN=未执行；FAIL=验证失败。阶段 0 网页验收须完成安全静态演示构建与平台政策复核；认证 HTTPS 回调不部署到 GitHub Pages，保留本机受控验证。历史章节中的旧阻塞顺序由本节及文末最新决策记录取代。产品 T01–58 不计入阶段 0 通过率。

| 验收项 | 最新状态 | 证据 / 缺口 |
| --- | --- | --- |
| Uni-app、Vue 3、TypeScript 双端架构 | PASS（历史构建证据） | H5 与 mp-weixin 构建均通过；后续改动后需再次回归 |
| 唯一 Supabase 真实 RLS / 隔离 / 事务 | PASS（已清理） | 14 条验证通过；云端临时对象清理及独立只读复核通过；不重跑写测试 |
| 免费套餐与 SMTP 截图核对 | PASS（截图时点） | 非实时历史值；重新发送、费用及额度须上线前复核 |
| 本地 PostgreSQL 合成数据加密恢复 | ACCEPTED | 用户明确接受既有独立实例恢复演练结果；Docker/WSL 不作为 V0.1.0 前置 |
| Supabase 完整灾备 | DEFERRED / NOT PASS | 迁移后 public schema 备份、归档校验和本机隔离恢复已 PASS。Auth、Storage 对象和项目设置仍待正式上线前处理 |
| 邮件 HTTPS 回调页 | 本机测试可用；公网回调 BLOCKED | 不发布认证/密码处理页到 GitHub Pages。未来须另寻符合平台政策且零额外费用的托管地址；当前不修改 Supabase allowlist |
| GitHub Pages 安全演示 | PASS（线上静态演示） | 用户截图确认站点已发布；HTTP 200；独立 Chrome 线上验证首屏、草稿回读、合成图片及离线刷新通过 |
| 中国大陆网页访问 | BLOCKED / NOT RUN | 静态演示线上验证通过；大陆家庭 Wi-Fi 与蜂窝网络及真实 Auth、邮件、业务图片仍需实测 |
| 微信登录、绑定、真机、资质及合法域名 | DEFERRED / NOT RUN 至 V0.7.0 | 保留 mp-weixin 架构和编译回归；不得把模拟测试写成真机 PASS |
| 高危依赖 GHSA-p2ph-7g93-hw3m | 已处理并待本轮回归 | `@intlify/message-resolver` 从 9.1.9 通过窄覆盖升至 9.1.11；当前审计 high=0，critical=0；仍有 12 项 moderate/low 告警 |
| V0.1.0 准入 | IN PROGRESS | 用户已批准 V0.1.0，user_settings 迁移及结构权限验证通过，真实账号联调待单独确认。

| 任务 | 本次证据 | 完整验收与缺口 |
| --- | --- | --- |
| P0-01 双端 | PASS，Uni-app 同一 Vue SFC 和 TS 服务构建 H5、mp-weixin。Chrome、Edge 均能保存、更新缓存、断网刷新并读回草稿 | BLOCKED，缺微信真机请求、文件与显示，缺手机安装实测 |
| P0-02 后端 | PASS，Production 的真实 A/B JWT、双向 RLS、匿名拒绝与事务回滚；管理端复查全表 0 行。另有 PGlite 演练及只读云检查 5/5 | 真实云端 RLS 与临时对象清理 PASS；私有 Storage 权限与跨设备会话未测，完整 P0-02 仍 BLOCKED |
| P0-03 邮件 | 人工实测 PASS：注册收信、确认前拒绝、确认回调、确认后登录、改密、新旧密码、重复链接失效。测试邮箱已确认非团队邮箱；Free 用量截图已审阅，SMTP 30 封/小时、用户间隔 60 秒 | 预览 HTTPS 回调尚未配置；需精确 URL allowlist 实测 |
| P0-04 微信与绑定 | PASS，服务端原型在隔离身份夹具下验证签发、轮换、注销、拒绝冒用、绑定冲突及绑定后 RLS 隔离 | BLOCKED，缺真实 code 交换、持久化映射、可信数据库连接及双端同 ID |
| P0-05 微信平台 | 官方文档确认临时 code 必须回传服务端换取身份；网络要求覆盖 request/upload/download/socket、HTTPS 与备案；构建 `urlCheck=true` | BLOCKED，未提供 AppID、主体/类目/备案状态、三个网络域名或真机条件；workers.dev 不能视为已满足小程序合法域名要求 |
| P0-06 托管和网络 | GitHub Pages 无认证演示部署并线上复测 PASS；正确项目路径为 `/FoodDay/`；正式认证网页不部署 Pages | 用户已完成 Pages 部署，Chrome 线上首屏及核心技术演示 PASS；大陆静态演示网络 NOT RUN。该限制不阻塞 V0.1.0 本地开发 |
| P0-07 图片 | PASS，本机文件选择、合成图压缩、图标解码、构建目录计量 | BLOCKED，微信最终包体、真机处理、上传和私有对象授权与限额 NOT RUN |
| P0-08 迁移恢复 | 迁移后结构与静态权限 PASS；PGlite 快照及独立 PostgreSQL 17.12 加密归档恢复已通过 | DEFERRED，完整 Supabase 灾备与隔离恢复仍待正式上线前验证；锁文件风险按最新审计记录管理 |

## 2. 环境与复现

Windows，Node 24.24.0，pnpm 11.25.0，Git 2.56.0.windows.4。工作目录初始为空，从用户交接包还原 10 份文档后初始化本地 Git。最初未发现可用的 Docker、Supabase CLI、psql、微信开发者工具。后续已准备便携 CLI 与 PostgreSQL，见 P0-08。未安装系统服务。

| 直接依赖 | 固定版本 | 许可证 |
| --- | --- | --- |
| DCloud uni-app、uni-components、uni-h5、uni-mp-weixin、uni-cli-shared、vite-plugin-uni | 3.0.0-5030920261208003，编译器显示 5.39（Vue 3） | Apache-2.0 |
| @dcloudio/types、TypeScript | 3.4.31、5.9.3 | Apache-2.0 |
| Vue、@vue/runtime-core、vue-i18n | 3.5.47、3.5.47、11.5.2 | MIT |
| Vite、vue-tsc、@types/node | 6.4.6、3.4.2、24.10.1 | MIT |
| PGlite、playwright-core | 0.6.3、1.66.0 | Apache-2.0 |
| Biome | 2.6.11 | MIT OR Apache-2.0 |

从仓库根目录运行。首次安装使用 `pnpm install --ignore-scripts` 生成锁，复现用下列冻结安装。安装成功后，本次在受限终端设置 `$env:pnpm_config_verify_deps_before_run='false'` 避免跨沙箱切换 pnpm 存储目录。构建与浏览器测试获准在本机运行。浏览器测试仅监听 127.0.0.1，使用临时浏览器上下文。

```powershell
pnpm install --frozen-lockfile --ignore-scripts
pnpm lint
pnpm typecheck
pnpm test
pnpm build:h5
pnpm build:mp-weixin
pnpm test:browser
$env:BROWSER_CHANNEL='msedge'
pnpm test:browser
$env:BROWSER_CHANNEL=$null
node tools/smtp.mjs
pnpm probe:network
pnpm peers check
pnpm audit --json
pnpm preview
```

| 实测 | 结果 |
| --- | --- |
| Biome / vue-tsc | PASS，26 个源码、工具及原型文件无报告，严格 TS 无错误。Uni-app 按钮 type 表示样式，App.vue 使用全局 page 样式，对应规则在指定文件单独配置 |
| `pnpm test` | 14 通过、0 失败、0 跳过，含认证、请求、PGlite 文件恢复、云 DDL 隔离演练和云探测页模拟 |
| 浏览器回归 | Chrome 159.0.8154.60 与 Edge 159.0.4402.55 各 `pnpm test:browser` 2/2、`pnpm test:mail` 1/1 通过；云探测 UI 1 项为模拟、不访问云。另有 5 项真实项目只读检查 |
| H5 / 微信构建 | 均 PASS。H5 `dist/build/h5` 共 10 文件 159,092 B。微信 `dist/build/mp-weixin` 共 10 文件 73,206 B，含项目配置。未填正式 AppID，生成 `touristappid`，编译器提示不能使用 uni 统计 |
| 配置防护 | 测试 URL 配合 `invalid_fixture` 时 H5 构建按预期拒绝，空配置重新构建成功。前端仅接受指定格式的项目 URL 和 publishable key，仍需人工确认唯一项目归属 |
| 本地预览 | Vite preview API 返回 200 且包含 manifest。`pnpm preview` 使用本机回环地址。从浏览器打开终端显示的地址，测试保存和重载 |
| 依赖风险 | FAIL。第一次审计 1 critical、25 high、24 moderate、9 low。修补后 0 critical、1 high、7 moderate、5 low。`pnpm peers check` 仍报告 Vite 不在 DCloud 插件、legacy、vue-jsx 声明范围 |

官方 [DCloud 模板](https://github.com/dcloudio/uni-preset-vue/blob/vite-ts/package.json) 的 Vite 5.2.8 和初试的 5.4.21 均落入本次审计高风险区间。选择 6.4.6 并在 `pnpm-workspace.yaml` 锁定若干传递依赖，实际双端构建通过，未证明其他插件或后续页面兼容。剩余 high 为 `@dcloudio/uni-cli-shared → @intlify/vue-devtools → @intlify/message-resolver@9.1.9`，本次审计无直接修复版。开发工具依赖的告警不能直接判定网页可受影响。保持本地预览，仅使用可信输入。发布前检查实际打包路径、上游修复及替换可行性，重跑审计和回归。不得为消除告警回退至已知风险版本。

**构建依赖补验（2026-12-17）**　在 PowerShell 中设置 `$env:FOODDAY_BUNDLE_PROBE='1'`，依次执行 `pnpm build:h5` 和 `pnpm build:mp-weixin`，结束后设置 `$env:FOODDAY_BUNDLE_PROBE=$null`。可选探针仅输出 Rollup 生成的 JS 分块模块 ID 总数和目标包匹配数。H5 共 23 个、微信共 16 个，均未匹配 `@intlify/message-resolver` 模块路径。检查不覆盖预打包代码、直接拷贝的文件及构建进程。依赖仍在锁文件中，审计风险保留。本轮未修改依赖版本。

此前对 `git ls-files --others --exclude-standard` 列出的 43 个文件和双端文本产物做特征扫描。Supabase secret、JWT、私钥头、GitHub 令牌、含密码的数据库连接及微信 AppID 规则命中 0 项。扫描仅覆盖列出的常见格式，不能替代发布前人工审查。

## 3. Supabase 云端、额度和邮件设置

### 用户提供的控制台截图

| 项目 | 截图中的值 | 结论 |
|---|---:|---|
| 套餐/周期 | Free；本账期未超额 | 用户截图证据，未操作控制台 |
| 数据库 | 0.028 / 0.5 GB（6%） | 约剩 0.472 GB |
| 出站流量 | 0.001 / 5 GB | 约剩 4.999 GB |
| 缓存出站 | 0 / 5 GB | 截图额度未使用 |
| Storage | 0 / 1 GB | 截图额度未使用 |
| Log ingestion | 0.001 / 1 GB | 截图显示低于 1% |
| MAU | 1 / 50,000 | 按截图约剩 49,999 |
| Edge Function | 0 / 500,000 | 截图额度未使用 |
| Realtime | 0 / 2,000,000 messages；峰值 0 / 200 connections | 截图额度未使用 |

这是用户截图所示某一时点，不是持续监控或未来使用保证。数据库占用不等同于应用业务数据量；此前用户说明没有正式业务数据。

| 项目设置 | 截图中的值 | 阶段 0 处理 |
|---|---|---|
| 自定义 SMTP | 已开启；`smtp.qq.com:465`；密码掩码 | 用户此前实测非团队邮箱注册与重置通过。授权码未读取、未记录 |
| 单项目邮件速率 | 30 封/小时 | Supabase 项目限速。QQ 发件方独立限额及实时剩余发信量未知，避免重复点击 |
| 同一用户邮件间隔 | 60 秒 | 截图值；不是未来送达承诺 |
| 注册/登录 | 30 次/5 分钟/IP | 截图值 |
| OTP 验证 | 30 次/5 分钟/IP | 截图值 |
| Site URL | `http://localhost:3000` | 与本机邮件验证入口一致 |
| Redirect URLs | 列表显示 No Redirect URLs | 将来测试预览邮件流程需另加精确 HTTPS 回调。尚未更改；不使用通配符 |

截图核对与 T02 邮箱人工验收均 PASS。预览 HTTPS 回调仍 BLOCKED：当前静态 H5 未实现回调，等有对应接收页面后再添加精确 Redirect URL 并实测。没有查看 SMTP 授权码、账单详情或截图未展示的字段。

### 真实 Supabase RLS 与事务

在执行临时云端探测前，唯一项目的 5 项自动化只读探测已通过：Auth 公开设置可读、邮箱注册开启并要求验证、REST schema 根路径不对匿名开放、Storage 匿名列表可响应、随机探测表名不可见。没有建立云端业务行或表，因此只读结果不能证明真实 JWT 的行级隔离或事务。

本次使用的 [云端探测 SQL](../prototype/cloud-probe-review.sql)，以及只监听 `127.0.0.1` 的 `pnpm probe:cloud` 页面。SQL 的精确影响是在 `public` 新建 1 张 `foodday_p0_cloud_probe` 临时表、4 条 RLS 策略和 1 个 `SECURITY INVOKER` 回滚探测函数；授权仅限 `authenticated`，并通知 PostgREST 刷新 schema cache。不改现有表、行、Auth 设置、Storage 桶或正式迁移。探测页需两个独立测试账号：每账号最多插入一行，验证自有读写、跨账号读取/更新/删除、伪造归属拒绝、匿名拒绝和事务回滚。每个运行使用随机 UUID，成功或失败时自动尝试逐账号清理本次行并退出会话；失败显示运行 UUID 供清理定位，不输出凭证。SQL 文件末尾仅有简化的清理示意，不用于实际运行；本轮使用核对对象身份及空表的保护事务。浏览器模拟仅验证本机页面请求流程，不是云端证据。

#### FoodDay 云端只读预检 · 2026-12-17

在已登录的目标项目 `FoodDay / main (PRODUCTION)` SQL Editor 中，执行的仅为 `SELECT` 聚合查询。输出：临时表名称可用 `true`；回滚函数名称可用 `true`；有两个以上已确认账号 `false`；有效 Auth 用户记录 `1`；邮箱已确认记录 `1`。本次无结果含邮箱或用户 ID。**首次只读预检 PASS，目标身份与对象冲突检查 PASS；当时双账号条件未满足。** 用户报告账号 B 已完成确认后，在同一项目复跑查询：临时表名、函数名和双账号就绪状态均为 `true`，未删除账号 2 个，均已确认。**双账号前置条件 PASS。** 初次交接时用户点击了空白主编辑器，收到空查询提示。随后只读复查确认未创建对象；改在主编辑器填写并核对完整脚本后由项目所有者运行，控制台返回成功。

本机 PGlite 隔离演练 PASS。原先回滚探针插入重复主键会先触发唯一约束错误，现改为更新自有行后主动抛错，实测恢复原值。已补测匿名插入拒绝、双账号清行、DELETE 返回 204 但记录仍在时页面显示 BLOCKED。

#### FoodDay 云端双账号实测

用户在本机验证页运行真实测试并回复“全部 PASS”，已从页面独立核对 **14 条 PASS**，无 FAIL/BLOCKED 提示。验证对象仅为本次新建的测试表、4 条 RLS 策略和 `SECURITY INVOKER` 函数，未使用管理员凭证代替测试用户。只保留脱敏状态：

| 检查 | 云端实测结果 |
|---|---|
| 两个独立账号 | 分别登录成功，身份不同；各成功插入一条自己的测试行 |
| RLS 双向隔离 | 各自读取 1 行，互读、交叉更新及删除均影响 0 行；双方伪造他人归属均为 HTTP 403 |
| 匿名访问 | 读、写均被拒，HTTP 401 |
| 原子回滚 | RPC 返回预期 HTTP 400，随后复查原测试行值未改变 |
| 测试行清理 | A、B 分别清行并读回复核为 0；管理端独立复查整个探测表为 0 行 |
| 临时对象清理 | 项目所有者执行保护事务后，`probe_table_removed=true`、`probe_function_removed=true`。管理端另开查询，只读复查 `probe_table_absent=true`、`probe_function_absent=true`、`probe_policy_count=0` |

2026-12-17 清理交接时曾选中旧初始化查询，返回 `42P07`（探测表已存在）；这不是清理事务的结果。随后以只读事务复核表和函数身份均匹配，且禁用行过滤的管理端查询确认全表 0 行。项目所有者在独立 SQL 编辑器中执行标明 `FoodDay P0 CLEANUP ONLY` 的保护事务；之后通过系统目录单独复查表、同名函数及附属策略，结果为 `true / true / 0`。**临时对象清理 PASS。** 本轮未删除测试 Auth 账号，未改现有业务数据、正式 schema 或 Auth/Storage 配置。

上述 PASS 不代表正式业务表、私有 Storage、真实备份恢复或跨设备会话已验收。

### 云端验证操作顺序

1. 已进入项目所有者登录的 Supabase Dashboard。若会话过期，仍由项目所有者本人在浏览器登录。当前 `.env.local` 只有前端公开参数，不能执行管理 SQL。不要把凭证交给聊天或写入仓库。
2. 先在控制台核对唯一 `FoodDay` 项目的 `main (PRODUCTION)` 和本机公开配置对应同一项目。在 SQL Editor 的新查询中单独运行 [只读预检](../prototype/cloud-preflight.sql)。它只返回三个状态布尔值和两个计数，不列出邮箱、用户 ID 或样本数据。本地 PGlite 的只读事务已验证无冲突、同名视图、函数重载、未确认和已删除账号这些情况。**云端只读预检 PASS**。
3. `table_name_free` 与 `function_name_free` 必须均为 true。任一为 false 或查询报错就停止，不覆盖、复用或删除同名对象。`two_confirmed` 仅表示库内至少两条未删除且有邮箱确认时间的用户记录。即使为 true，也要确认 A/B 都是本人可控、可登录的独立测试账号。如需注册 B，运行 `pnpm probe:mail`，由本人在 `http://localhost:3000/` 完成注册确认后重新预检。不得使用他人账号。
4. 用户已批准本轮临时对象和测试后清理。满足条件后只执行 [初始化 SQL](../prototype/cloud-probe-review.sql) 的 `begin` 至 `commit`。该表是普通持久表，断开连接不会自动删除。初始化失败立即停止，保留脱敏错误码。不要重试建表或运行清理。
5. 初始化成功后，PowerShell 中仅给本次命令启用本地开关。打开 `http://localhost:3010/cloud-probe`，本人输入两个测试账号并点击「运行权限与事务测试」。本机服务只提供页面和公开配置。测试会登录、写入两条临时行、验证隔离及回滚、尝试清行并退出本次会话。只记录状态、HTTP 码和行数。

```powershell
$env:FOODDAY_CLOUD_APPROVED='1'
try { pnpm probe:cloud } finally { Remove-Item Env:FOODDAY_CLOUD_APPROVED -ErrorAction SilentlyContinue }
```

6. 正常结果包括 A/B 各自读取 1 行、交叉读取及修改 0 行、拒绝伪造归属和匿名读写、回滚后 `owner-A` 不变、两个账号清理复查均为 0。浏览器只看得到各自可见行。再由管理端执行 `select count(*) from public.foodday_p0_cloud_probe;` 核对全表。清行不明、对象来源不明或出现意外数据时停下，保留运行编号在本地核对。只在确认本次创建且全表为空后清理。清理事务设置短锁超时，在锁内复核对象标识及表为空，先清理指定函数，再清理指定表及其策略，均使用 RESTRICT，不使用 CASCADE。标识不符、发现残留行、存在外部依赖或锁超时均中止，保留对象。保护条件已在隔离 PGlite 验证。清理后另开查询，只读确认两个名称都已释放，且该探测表附属策略为 0。没有执行及复查结果前不能标记清理完成。此为复现流程，本轮已结束，无需重跑初始化、验证或清理。

### 备份与本地恢复

`tests/db.test.mjs` 在隔离 PGlite 中写入两个模拟用户的记录，生成快照文件到系统临时目录，从磁盘读入全新 PGlite 实例后复查每用户 RLS、迁移列和值；覆盖事务回滚。测试清理自己的临时目录。**本地模拟快照文件恢复 PASS。**

#### P0-08 · 2026-12-17–18 本地 PostgreSQL 隔离恢复

[完整恢复手册与免费安装步骤](PHASE0_RECOVERY.md)列出工具版本、仓库外目录、安全边界、导出授权、分类恢复与验收方法。已校验并解压 PostgreSQL 17.12 和 Supabase CLI 3.6.0。独立本地目录完成 CLI init，未关联云项目。Windows 11 家庭版 23H2，硬件虚拟化可用，WSL 和虚拟机平台未启用，Docker 未安装。

| 范围 | 实际证据 | 状态 |
|---|---|---|
| 原生 PostgreSQL | PowerShell 7 运行 [restore-lab.ps1](../tools/restore-lab.ps1)。只监听回环地址的两个新集群，合成数据 pg_dump → DPAPI 加密 → SHA-256 → 解密 → pg_restore。篡改密文被拒 | PASS |
| 恢复结果 | 已知金额、未知 NULL、主键、两种角色授权、强制 RLS、双向隔离、伪造归属拒绝及事务回滚。角色在目标重建，未测试真实所有者映射 | PASS（仅合成夹具） |
| 安全收尾 | 仓库外受限目录仅当前用户和 SYSTEM 可访问。运行实例、初始化临时密码文件及 vault 文件均为 0。两份合成加密样本保留在 lab | PASS |
| 实际 public 结构 | 首次本地导入与空库默认 public 冲突，已停止。改为独立 foodday_lab 结构通过。未验证实际 public 导入及受管扩展 | BLOCKED |
| 完整 Supabase 栈 | 缺支持的容器运行环境。跨设备密钥恢复、真实 Auth、实际图片、Storage 权限及配置尚未验证 | BLOCKED |
| 云备份 | 已制定只读方案。按用户要求未连接源项目、未导出云数据、未修改云库。源版本和实际覆盖范围待授权后核实 | NOT RUN |

本轮回归通过。Lint 26 个文件、TypeScript 检查、单元与集成测试 14/14、H5 与微信小程序构建。原生 PostgreSQL 演练单独执行。无新增正式迁移。真实验收依据见[数据库文档](DATABASE.md#阶段-0-真实备份恢复验收)。

## 4. 实验边界和设计决定

### 客户端与图片

`src/pages/TechProbe.vue` 是唯一页面。仅写 `foodday:p0:guest:v1` 测试文字，图片在本地选取并显示大小。按 `.env.example` 在本机创建 `.env.local` 并重建后，才显示读取 Auth 公开设置的按钮。通过 `uni.request` 发 GET `/auth/v1/settings`，不写数据。已测试 HTML 回退、HTTP 403、网络失败、缺少配置。已通过两个浏览器完成真实 Auth 请求，详见下方补测。

- 本地可信回环上下文通过测试。`tools/pwa.mjs` 生成原创饭碗图标和 manifest，scope 为 `/`，首轮缓存 9 个公开文件，版本 `f5bf24475862e446`。SW 按内容生成版本，跳过跨域、带查询参数、授权头及非 GET。测试替换版本，确认旧缓存清理和断网后草稿仍在。未验证真实 HTTPS 安装、手机持久化及账号隔离。320、390、430、1280 px 均无横向溢出。截图在 `test-results/p0.png`，仅本地生成。
- 两个浏览器都成功读取原创 PNG。独立 Canvas 实验把确定性生成的 2400×1600 测试图以 1200×800、JPEG 质量 0.6 编码，对照文件 3,361,574 B，结果 256,852 B。未上传。真实照片、方向、定位去除、微信 `compressed` 的实际效果和服务端 MIME 校验需另测。
- 50 张图按每张 100–300 KB 估算为 5–15 MB，优先主包保留占位和启动资源，业务页后续按需分包，图片用授权静态资源懒加载。按每图 250 KB、1 GB 的 80% 粗算约 3,200 张，未扣其他占用。实际看控制台。私有桶按用户路径授权，接近上限暂停新增，不自动升级。

### 真实项目只读补测 · 2026-12-17 14:22–14:27（上海时间）

使用唯一项目的公开 URL 与 publishable key。未使用服务端密钥、未发送邮件、未创建用户、未读写业务行、未上传文件。公开参数会编入本地客户端产物，`.env.local` 和 `dist/` 均由 Git 忽略。未部署到外部站点。

| 探测 | 响应及耗时 | 结论 |
| --- | --- | --- |
| Auth 设置 | 200，744 ms | `external.email=true`、`disable_signup=false`、`mailer_autoconfirm=false`，邮箱注册已启用，要求邮箱确认。无法由此判定 SMTP 提供方或实际送达 |
| Auth 当前用户 | 401，615 ms | 只有公开参数、无用户会话时访问被拒 |
| REST 根路径 | 401，700 ms | 首次预期 200 导致 1 项失败。服务明确要求 Secret API key，改为验证拒绝原因，未在客户端使用高权限密钥 |
| REST 实验表 | 404，588 ms，`PGRST205` | 用本地夹具表名、`limit=0` 确认 PostgREST 已响应。该表在当前 API schema 中不可见，真实查表和 RLS 验收仍待执行 |
| Storage 桶列表 | 200，729 ms | 匿名可见 0 个桶。不能推断桶总数或私有对象隔离效果 |

以上 5 项只读检查复测均符合预期。H5 实际点击“检测公开设置”后，Chrome 和 Edge 均收到 HTTP 200 并显示邮箱启用，未将跨域响应写入 Cache Storage。Edge 首轮断网重载等待草稿 8 秒超时。测试改为等待新版 Service Worker 接管并激活后再断网，Edge 两轮与 Chrome 一轮各 2 项通过，Auth 点击到显示分别为 1702、1250、1321 ms。尚未验证更新过程中突然断网的表现。仅记录本机样本，不能证明国内多运营商可用性。微信只完成带配置的编译。

以下命令只在明确需要联调时运行。先按上文完成双端构建，普通 `pnpm test` 不调用云项目。

```powershell
node --test tests/supabase-live.mjs
$env:FOODDAY_LIVE='1'
pnpm test:browser
$env:BROWSER_CHANNEL='msedge'
pnpm test:browser
$env:BROWSER_CHANNEL=$null
$env:FOODDAY_LIVE=$null
```

### 数据库与微信会话

2026-12-17 补测两个场景。其一，在同一个网关进程内并发请求绑定同一微信身份或同一邮箱身份，每组恰有一个成功，冲突方被拒，成功方重复确认后归属不变。其二，隔离数据库预置两个不同的模拟邮箱用户及各自的记录，绑定模拟微信身份后，A 和 B 经签名会话各自仅读回原记录。跨账号改绑被拒，A 刷新后旧会话失效，注销后拒绝访问，B 仍能读取自己的记录，A 重新登录仍能读取原记录。未访问微信或云数据库，未覆盖分布式并发、真实微信凭据、重启后的归属持久性。

[数据库测试](../tests/db.test.mjs) 在全新 PGlite 内创建无 RLS 绕过权的角色和 `auth.uid()` 测试替身。网关校验会话后用事务局部设置传入身份。A、B 各插一行，双方只能看到自己的记录。伪造归属的写入和改归属均失败，删除对方影响 0 行，匿名读取被拒。`security invoker` 函数写后主动抛错，旧数据保持两行。追加 `revision` 后用 `dumpDataDir()` 在另一内存实例恢复，两行版本均为 1，权限复测通过。无云端迁移。未覆盖真实 JWT、PostgREST、私有对象、并发连接及完整灾备。

[网关原型](../prototype/gateway.ts) 仅在测试进程中执行，未暴露 HTTP 入口。服务端固定 AppID 和密钥通过微信接口交换临时 code，丢弃会话密钥。邮箱证明由服务端请求项目 `/auth/v1/user` 并检查邮箱已验证。原型使用 HMAC 签名随机会话标识，访问有效期 5 分钟，刷新凭证只保存摘要，轮换后旧凭证无效，绝对上限 24 小时。注销删除会话。仅由网关校验，此凭证不能直接提交给 Supabase 作为 JWT。外部身份接口用夹具测试，包含模拟微信拒绝重复 code。

绑定需要确认和两份有效证明。邮箱先行时，将未分配的 `appid + openid` 映射到已验证邮箱的 UUID。微信先行时原型只生成进程内 UUID，重启即丢失。重复独立账号拒绝自动合并。真机前还须验证微信先行后如何关联 Auth 用户、双方近期再验证、绑定挑战防重放、唯一约束与并发冲突。候选网关必须逐请求校验、在可信事务中使用最小权限角色并隔离连接，私有 Storage 另验。若不能安全实现，微信继续阻塞。参考 [微信登录](https://developers.weixin.qq.com/miniprogram/dev/framework/open-ability/login.html)、[Supabase 会话](https://supabase.com/docs/guides/auth/sessions)、[RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)。

## 5. 免费服务和网络

以下为 2026-12-17 查阅的公开方案，仍需以实际账号控制台为准。仅运行了手动触发的只读探测。首轮沙箱外连被拒，表中为获准后在本机重测的结果。

| 服务 | 零费方案与风险 |
| --- | --- |
| [Supabase Free](https://supabase.com/pricing) | 严格只使用一个项目。公开额度含数据库 500 MB、文件 1 GB、出站 5 GB、缓存出站 5 GB。关注不活跃暂停和 Auth、Functions 用量。已按用户截图核对账户配额 |
| [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp) | 内置发信限项目团队、默认 2 封/小时，无法直接用作好友注册。保留验证，不邀请朋友成为项目管理员来收信 |
| [Brevo 免费 SMTP](https://www.brevo.com/free-smtp-server/) | 候选，公开上限每天 300 封。`smtp-relay.brevo.com:465` 实测 TLS 1.3，证书通过，220，491 ms。仅握手。需实测能否在零新增域名费用下验证已有发件身份，并获准发送事务邮件。如果要求购域名或付费，暂停开放注册 |
| [Cloudflare Pages Free](https://developers.cloudflare.com/pages/platform/limits/) | 每月 500 次构建。比较方案。本轮选用 Workers Static Assets 准备静态预览，未部署 |
| [Netlify Free](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/) | 积分制免费方案每月 300 credits，硬上限。需核实账号适用计划和耗尽后的可用性。禁用任何付费增项 |
| [微信网络要求](https://developers.weixin.qq.com/miniprogram/dev/framework/ability/network.html) | 官方文档要求服务器域名经过 ICP 备案。逐项验证 HTTPS、request、uploadFile、downloadFile 和图片域名。不能预设 Supabase 或免费托管默认域名可用。若无现成合规免费域名，或主体/认证/备案要求付费，暂停正式发布，保留平台许可范围内的开发验证 |

**本机 HTTPS 取样**　Windows，2026-12-17 12:26:26（UTC+8），Node fetch 并行 GET，不跟随重定向，12 秒超时。单次耗时含读取响应体。未确认实际出口地区、运营商和代理情况，不能据此为大陆网络选型。

| 公开站点 | HTTP | 字节 | 毫秒 |
| --- | ---: | ---: | ---: |
| cloudflare-pages-demo.pages.dev | 200 | 4,502 | 177 |
| netlify-templates.netlify.app | 200 | 35,216 | 716 |
| pages.cloudflare.com | 301 | 167 | 115 |
| www.netlify.com | 200 | 197,986 | 259 |

12:24 首测另一个 `cloudflare-docs.pages.dev` 收到 404、537 ms。替换为可用示例后复测。不同站点内容、大小与缓存不同，无法按上表排名。两个平台都未获取项目授权，实际部署数量为 0。

### P0-03 发件方式核对 · 2026-12-17

初次检查时 `Enable Custom SMTP` 为 OFF，后续用户已确认配置并保存。此前公开接口测试确认邮箱注册已开启且需要验证。沿用内置邮件服务时，仅团队成员邮箱可收邮件，不能验收普通好友的注册与密码重置。未改开关，未发送邮件。

[Brevo 免费计划](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan)可用于候选测试。[发件地址规则](https://help.brevo.com/hc/en-us/articles/14925263522578-Comply-with-Gmail-Yahoo-and-Microsoft-s-requirements-for-email-senders)说明公共邮箱或未认证域名的发件地址会临时替换。先确认是否已有可管理 DNS 的免费使用域名或项目专用邮箱。若只有公共邮箱，需先验证服务商允许发信、实际发件地址及送达情况。禁止为通过验收购买域名、关闭邮箱确认或向好友授予项目权限。该段为截图到来前的候选方案记录；后续用户截图已核实当前 Free 用量、SMTP 设置和本机回调。仅预览站 HTTPS 回调仍未配置，见“本轮续验结论”。

### 既有邮箱的 SMTP 连接补测 · 2026-12-17 14:49（上海时间）

用户有 QQ 邮箱和 Gmail。Windows 本机用 Node `tls.connect` 对两个主机分别连接 465 端口，指定同名 SNI 和 8 秒超时，读取首行即断开。复测可将 `tools/smtp.mjs` 的 host 在本地分别设为下表地址。未发送任何 SMTP 命令，未读取账号凭证，未更改云配置。

| 主机 | TLS 证书校验 | SMTP 欢迎码 | 本机单次耗时 |
| --- | --- | --- | --- |
| `smtp.qq.com` | TLS 1.3 通过 | 220 | 155 ms |
| `smtp.gmail.com` | TLS 1.3 通过 | 220 | 763 ms |

用户选择 **QQ 邮箱作为 FoodDay 的阶段 0 发件邮箱**。Gmail 无需开启第三方授权。用户已确认保存 QQ 自定义 SMTP 配置并收到注册验证邮件。P0-03 / T02 的注册登录和密码重置实测结果见下文。

1. 本人登录 QQ 邮箱网页，点头像 → 设置 → 账号与安全 → 安全设置，按需开启 POP3/IMAP/SMTP 服务并生成独立授权码，建议备注 FoodDay。该凭证也可供收信协议使用。若需要额外付费，停止操作。
2. 在现有项目 Authentication → Emails → SMTP Settings 配置自定义 SMTP。发件地址和用户名均为完整 QQ 邮箱地址，显示名为饭饭日记 FoodDay，主机 `smtp.qq.com`，端口 `465`。本人将授权码直接填入 Supabase 的 Password 栏。不得写入聊天、仓库、客户端或日志。收件人可看到发件地址。保持邮箱确认开启。
3. 已使用本人控制的非团队测试邮箱完成真实注册、邮件确认和重置。保存配置不代表送达。若停止试用，可恢复自定义 SMTP 关闭状态，再从 QQ 邮箱的设备管理 → 授权码管理中单独撤销 FoodDay 授权码。

参考 [QQ 邮箱授权码官方说明](https://help.mail.qq.com/detail/106/985)、[Supabase 自定义 SMTP](https://supabase.com/docs/guides/auth/auth-smtp)。

### P0-03 本机邮件验证页 · 2026-12-17 15:08（上海时间）

用户确认已保存 QQ SMTP。复查 `node --test tests/supabase-live.mjs` 5/5 通过，注册开放、邮箱确认开启。公开接口无法验证 SMTP 登录或送达。本轮没有真实注册或发信，也没有云端写入。

- 运行 `pnpm probe:mail` 或 `node tools/mail-probe.mjs`。浏览器访问 `http://localhost:3000/`，只绑定本机 `127.0.0.1`。关闭可在启动终端按 Ctrl+C。服务只提供验证页、脚本及两项公开参数，忽略查询内容，不记录访问日志。不要部署该实验工具。
- 先核对 Supabase Authentication → URL Configuration，确认本机地址对应 Site URL 或 Redirect URLs 中的精确地址，避免通配符。测试结束移除仅为本次添加的回调。保留同一浏览器配置文件，在电脑上打开验证邮件。使用 [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow) 校验回调。浏览器保存临时校验值、操作类型、发起时间及邮箱摘要，成功兑换后移除，逾一小时再次打开时清除。密码、会话令牌不写本地存储。
- 手工使用未注册且不在团队内的受控邮箱。点击注册会在唯一项目创建 Auth 测试用户并触发邮件。受理后先验证未确认登录被拒，查收并点击链接，核对回调和密码登录。之后再发起重置，核对新密码有效、旧密码和重复链接失效。只记录状态和脱敏错误码，不保留邮件链接。未收到时先查垃圾箱及 Auth 日志，勿连续重发。
- `pnpm test:mail` 在 Chrome、Edge 各通过一次。测试拦截请求并模拟响应，覆盖点击前无发信、未确认拒绝、回调校验、登录退出、重置、无匹配回调和 429。实测本机首页 HTTP 200，打开时没有外部请求，访问 `/.env.local` 返回 404，向本地服务 POST 返回 405。常规本地测试 8/8、Chrome 原有浏览器测试 2/2、Lint、类型检查、H5 和 mp-weixin 构建通过。该轮为模拟测试，后续实收证据见下节。

### P0-03 注册邮件实收 · 2026-12-17 15:16（上海时间记录）

用户确认测试收件箱收到注册验证邮件，单次送达通过。没有收集邮箱地址、邮件正文或验证链接。尚未单独核实收件地址是否属于项目团队。复查本机验证页返回 HTTP 200，含密码登录入口。

### P0-03 注册确认与密码登录 · 2026-12-17

用户在唯一云项目的测试账号上人工实测，确认以下三项均为 PASS。邮箱未确认时，密码登录遭拒。打开注册邮件链接后，本机页面显示邮箱已确认。再次使用该账号密码登录成功。

本轮扩充 [浏览器模拟测试](../tests/mail-browser.mjs)，核对密码更新请求、旧密码被拒、新密码成功、重复回调不再显示改密表单且不发起二次兑换。Chrome 和 Edge 各 1/1 通过。模拟只证明页面按预期处理响应，无法证明真实邮件凭证已失效。本地测试 8/8、Lint、类型检查、H5 与微信小程序构建通过。构建首次因沙箱目录权限失败，获准后复测通过。

重置验收需核实重置邮件送达、回调成功、改密成功、旧密码被拒、新密码可登录，再从邮件中重开已用链接。若仅出现“没有匹配的本机请求”，只能记录本机拦截。服务端拒绝复用或过期凭证需另有明确错误证据。不要分享链接、密码或令牌。

### P0-03 改密失败反馈与按钮修正 · 2026-12-17

用户报告更新密码失败。截图停在发信请求已受理的旧页面，原注册和重置提示相同，无法据此确定请求种类、邮件送达或更新接口的返回结果。首次失败原因未确定，后续复测成功。未保存用户截图或邮箱地址。

验证页默认主按钮改为「登录」。点击「忘记密码」仅显示邮箱和「发送重置邮件」。受理后进入查收提示页，只有在同一浏览器打开重置链接并核对身份后才显示「更新密码」。注册有独立入口。旧版待处理请求的本机校验值仍兼容。已进入改密页时不要刷新，刷新会丢失内存中的临时会话。遇到失败时只需记录步骤、HTTP 状态及错误码。

先复现旧按钮断言失败，再用 Chrome 和 Edge 各通过 1 项模拟测试，覆盖 360 像素宽度、主按钮和发信分离、待收件页重载、模拟 422 同密码拒绝后换密码重试、已过期链接与错误脱敏。本地 8/8、Lint、类型检查、H5 和微信构建通过。浏览器回归初次与 H5 构建重叠，缺少生成中的图标，构建完成后 Chrome 复测 2/2 通过。未触发真实发信或改密。

### P0-03 密码重置复测 · 2026-12-17 15:45（上海时间记录）

用户确认已能正常修改测试账号密码，真实改密步骤记为人工实测 PASS。未确定首次失败是否由按钮混淆引起。本机验证页复查返回 HTTP 200，主按钮为「登录」。本轮未代用户提交密码或发信。

### P0-03 改密后凭证复测 · 2026-12-17 15:56（上海时间记录）

用户确认三项实际操作均符合预期。旧密码被拒，新密码可登录，重新打开已使用的重置邮件链接无法再次修改密码。三项按用户可见结果记为人工实测 PASS。没有单独采集回调错误码，无法区分服务端拒绝和浏览器本机拦截。未单独测试等待自然过期。无需再次改密或发信。

用户随后确认测试收件邮箱不属于 Supabase 项目团队。该项人工条件已通过。公开接口无法核实团队成员关系、免费套餐和剩余额度，后续已依据用户提供的控制台截图核对套餐与用量。

## 6. 补验顺序与用户配合

请只提供脱敏结果，不发送密码、令牌、邮件链接、SMTP 授权码或数据库凭证。

1. **云端 RLS**　真实 A/B RLS、事务回滚、测试行和临时对象清理均已通过。独立只读复查确认表和函数不存在、关联策略为 0，不用重跑。
2. **备份**　PGlite 与原生 PostgreSQL 加密恢复演练通过。请先按[免费安装步骤](PHASE0_RECOVERY.md)检查系统更新并准备 WSL 2 及兼容容器。导出需要另行授权。
3. **网页/大陆**　[预览指南](PHASE0_PREVIEW_GUIDE.md)及 `wrangler.jsonc` 已准备，未上传。仅在用户确认 Cloudflare 账户保持 Free 且无需付款/升级后，由用户决定是否部署。取得预览 URL 后用家庭 Wi-Fi 和蜂窝网络复测。现有 H5 没有邮箱回调处理页，先保留 localhost 回调配置。
4. **微信**　需用户提供脱敏主体类型、服务类目、备案状态、AppID 是否已申请、已备案 HTTPS API/upload/download 域名及开发者工具是否可用。workers.dev 与 Supabase 默认域名不视作备案域名证明。
5. 以上均属阶段 0。若出现付费门槛即停止；不改正式数据库、不购买服务、不进入 V0.1.0。

### 本轮续验结论 · 2026-12-17

| 用户要求 | 本轮结果 | 状态 |
|---|---|---|
| Supabase 云端真实 RLS、双账号隔离、事务 | Production A/B 实测及行清理共 14 条 PASS；管理端复查全表 0 行 | **PASS（RLS/回滚/测试行与临时对象清理）**；私有 Storage 权限和跨设备会话 NOT RUN |
| Free 套餐、截图时点用量、SMTP 限制、回调 | 用户截图显示 Free、截图时账期未超额；DB 0.028/0.5 GB、Egress 0.001/5 GB、Storage 0/1 GB、MAU 1/50,000。自定义 QQ SMTP 开启，截图为 30 邮件/小时、同用户间隔 60 秒；Site URL 为 `http://localhost:3000`，Redirect URLs 为空 | **PASS（截图核对）**；预览站 HTTPS 回调未列入 allowlist。静态技术页无需回调，邮件链路待有回调页后补配并实测 |
| 备份与本地恢复 | PGlite 快照和原生 PostgreSQL 加密归档均恢复通过。未导出 Supabase 云数据 | **本地演练 PASS；真实云端导出 NOT RUN，完整 Supabase 恢复 BLOCKED** |
| 免费网页预览及大陆网络 | Wrangler 静态资源配置、H5 输出目录和验收矩阵已准备；无 Worker 脚本、自定义域名或数据库绑定。尚未登录托管、上传或取得预览 URL | **方案 PASS；发布待用户账号操作；大陆实测 NOT RUN** |
| 微信真机登录、绑定、主体与合法域名 | 隔离夹具模拟通过 code 交换边界、会话轮换/注销、绑定冲突与 RLS。当前无真实 AppID、微信开发者工具、主体/类目材料、备案域名或真机记录 | **模拟 PASS；真实平台与真机 BLOCKED** |

新增测试复核：`pnpm lint`（26 个文件）、`pnpm typecheck`、`pnpm test`（14/14）、Chrome 与 Edge 各 `pnpm test:browser` 2/2、`pnpm test:mail` 1/1 均通过。云探测页面测试全程拦截 Supabase 请求。本轮重新构建 H5 和 mp-weixin 均通过。沙箱首次构建因上级目录访问受限失败，获准重跑成功。Chrome 与 Edge 的云探测模拟及默认关闭检查各 2/2 通过。上述是本地回归。云端另由用户执行已批准的临时初始化、实时双账号测试和临时对象清理；未执行正式迁移或部署。

清理结案后的本地回归：`pnpm lint`（26 个文件）、`pnpm typecheck`、`pnpm test`（14/14）、`pnpm build:h5`、`pnpm build:mp-weixin` 均通过。构建首次在沙箱内遇上级目录读取限制，获准在沙箱外复跑通过。已关闭本轮启用写入的本机云探测服务，未重跑云端 A/B 写入。

Cloudflare Workers Static Assets 官方说明静态资源请求和存储不另收费；任何 Worker 脚本请求另按 Workers 计费。当前配置只绑定静态目录、没有 Worker 脚本。仍需核实用户实际账户无需付款或升级。当前只准备部署配置，不能据此宣称已上线或中国大陆可访问。[官方计费说明](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)。

微信资格方面，工信部移动互联网应用程序备案通知范围明确涵盖小程序分发平台。它不证明 FoodDay 的主体、类目、账号费用或所选服务域名已获微信平台接受；这些仍需在真实公众平台账号与开发者工具中确认。[工信部备案通知](https://nmca.miit.gov.cn/zwgk/zcwj/wjfb/art/2023/art_1e97112f056141ffba534dfe9e822063.html)。

2026-12-17 再次读取微信登录与网络、Supabase 备份和 Cloudflare 静态资源计费四份官方说明，均返回 HTTP 200。微信登录的 code 只能使用一次，交给服务器换取身份。AppSecret 与 session_key 均留在服务端。需在公众平台确认实际主体可选的服务类目、备案状态、是否必须认证及是否收费，逐项验证 API、上传、下载和图片所用域名，若启用 WebSocket 还需核验相应域名。构建确认 `touristappid`、`urlCheck=true`，无真机实测证据。

真机验收按 T50、T51、T52、T55 执行。先核对实际 AppID、开发权限和域名白名单，再在不跳过校验的真机上测试获取 code、服务端换取身份、重登、刷新和注销。绑定时要求微信和已验证邮箱双重证明及显式确认。网页与手机应看到同一归属的数据，B 的数据不变。遇到重复绑定或两边各有独立账号时不得自动合并。仅记录脱敏状态和一致性结果。

### 人工验收清单

| 关联测试 | 证据或缺口 | 状态 |
|---|---|---|
| T02 | 用户实测注册、确认、登录、改密、新旧密码和重复链接；测试邮箱非团队成员 | PASS（人工） |
| 云端双账号 RLS / 事务 | 两个真实 Auth 会话、双向隔离、预期回滚及行清理；管理端全表 0 行 | PASS |
| 临时表、函数及附属策略清理 | 保护事务返回 `true / true`；管理端独立只读复查返回 `true / true / 0` | PASS |
| 本地 PGlite 快照恢复 | 磁盘导出/加载后逐用户 RLS 复核通过 | PASS（隔离本地） |
| 原生 PostgreSQL 加密恢复 | 独立源与目标，合成夹具和恢复断言通过 | PASS |
| Supabase 备份/完整恢复 | CLI 已准备，缺容器及云导出授权 | BLOCKED |
| GitHub Pages 安全演示 | Pages 已部署；已修复大小写敏感路径并完成线上功能复测 `/FoodDay/` | PASS（无认证） |
| 中国大陆双网络 | 尚无预览 URL 与大陆设备记录 | NOT RUN |
| 微信主体/域名/真机 | 未取得 AppID、资质与真机证据 | BLOCKED |

其他业务功能测试不属于本阶段，NOT RUN。

## 7. 变更、回滚与下一阶段建议

- 阶段 0 工程包含依赖锁、`.env.example`、`src/` 探测页、`tools/` 探测与构建、隔离原型、只读预检和已获批准的临时 SQL、测试、`wrangler.jsonc`、大陆网络指南和本报告。未修改 PRD、业务规则及数据模型原文。
- 正式迁移 0 项。`prototype/fixture.sql`、`prototype/add-column.sql` 仅适用于新建 PGlite 测试库，禁止云端运行。`prototype/cloud-probe-review.sql` 是经用户明确批准的阶段 0 临时探测 SQL，已在 PGlite 验证，项目所有者已在正确的 FoodDay 项目执行临时初始化并实测通过。清理仅限本次创建的对象和本次 run_id 行；若同名对象已存在或出现不明数据，停止执行。关闭测试进程即释放内存库。浏览器回滚时只清理本验证来源的 `foodday:p0:guest:v1`、`foodday-p0-` 缓存和该来源 SW。移除本地预览即可停止使用，不需要线上回滚。
- 真实升级前，按[官方备份说明](https://supabase.com/docs/guides/platform/backups)和[恢复指引](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)分别核对角色、schema、数据、Auth 身份、配置与 Storage 对象，私密加密保存并校验。先在隔离实例恢复，比较记录、对象摘要、权限和登录。任何差异均暂停，待确认目标、风险和恢复方案后才可追加迁移。严禁远程 reset、清空或覆盖种子。
- **下一步仍属阶段 0**。Free 额度截图已核对，真实双账号验证与临时对象清理已关闭。原生 PostgreSQL 已验证，下一步准备本地 Supabase 容器并验证合成身份与文件，未获授权不导出云数据；可并行由用户核对免费预览账号及微信主体条件。其余阻塞项见本轮续验结论表。微信卡住时可单独评估 Web 候选，双端正式版保持阻塞。
- **仅供确认后的 V0.1.0 规划**。先建公开仓与分支、CI、Pinia 和响应式五导航，再做游客入口、邮箱流程、首次偏好和个人 RLS，先本地迁移再评审。按 T01–04 验收，T01 所需完整 50 道菜依赖 V0.2.0，需先确认跨阶段验收口径，不能用夹具冒充。未经用户明确确认不启动。


## 2026-12-18 用户调整与本轮网页准备

- Docker Desktop 未安装、WSL 2 未启用；二者不再是 V0.1.0 准入条件。既有 PostgreSQL 17.12 合成数据加密恢复由用户接受。真实 Supabase 完整备份（结构、业务数据、Auth、Storage 对象、权限和配置范围）及隔离恢复仍为 DEFERRED，正式上线前必须完成并记录差异，未完成则正式上线仍 BLOCKED。
- 微信真机登录、邮箱绑定、主体/类目、备案及合法域名核验均转至 V0.7.0；保留双端代码架构和每轮 H5/mp-weixin 编译回归。
- 新增 `pnpm build:preview`，在 H5 静态产物中加入独立 `/phase0-mail/` PKCE 邮件测试页。页内只使用 Supabase URL 与 publishable key，不含服务密钥；回调按当前 HTTPS 源站和固定路径生成，回调参数通过 `history.replaceState` 从地址栏清理，Auth 请求使用 `cache: no-store`，路径不纳入 PWA 预缓存。此为待部署的本地实现，HTTP 响应头、线上链接及真发真收仍待实测。
- Cloudflare Free 发布和 Supabase 回调白名单操作尚未执行；不得把本机产物称为预览已上线。预览首次上传只限 `dist/build/h5`，不上传仓库、`prototype`、`.env.local`、测试数据或备份。
- 当前阶段 0 网页准入链：本轮测试与秘密扫描通过 → 用户本人登录 Free 托管账户且确认零费用 → 部署候选 → 由项目所有者将确切 HTTPS `/phase0-mail/` 加入现有项目 Redirect URLs（保留 localhost，不改 Site URL、不用通配符）→ 本人执行邮箱验证/重置新旧密码复测 → 大陆家庭 Wi-Fi 与蜂窝实测 → 输出网页验收报告并等待批准。任何步骤失败或未做都保持 BLOCKED/NOT RUN。
- 高危公告 GHSA-p2ph-7g93-hw3m 指向 `@intlify/message-resolver@9.1.9`（易受原型污染，受影响范围 `>=9.1.0 <9.1.11`）。通过窄 pnpm override 解析至 9.1.11；2026-12-18 公共 npm audit 复查 high=0、critical=0，moderate=7、low=5。使用路径来自 DCloud Uni 依赖树；先前 Rollup 探针只能说明该包未在最终 chunk 模块表中，不足以消除构建工具/依赖供应链风险。需跑完本轮双端构建；每次升级 Uni 版本复查 override 是否仍需要。


## 2026-12-18 GitHub Pages 方案调整（部署结果见文末复验）

| 项目 | 结果 | 状态 |
| --- | --- | --- |
| 公开仓库 GitHub Pages Free 资格与项目路径 | 官方文档已核对：Public repo 可用 Pages Free，项目 URL 位于 `<owner>.github.io/FoodDay` | PASS（政策核对） |
| Pages 用于 FoodDay 登录/密码回调/SaaS | 官方明文限制不允许用于 SaaS，也不应处理密码等敏感交易 | FAIL / 禁止采用 |
| 安全静态演示构建 | `pnpm build:pages` 已设置 `/FoodDay/`，清空 Supabase URL 和 publishable key；线上部署后静态首屏、合成图片、草稿持久化及离线刷新通过 | PASS（静态构建） |
| GitHub Actions Pages 发布 | 用户完成部署，线上静态演示复验通过 | PASS |
| Pages HTTPS/Auth 邮件回调 | 不将邮箱确认/重置密码页面放在 Pages；Supabase allowlist 保持未改 | NOT RUN（按安全边界禁用） |
| 中国大陆静态站实测 | 待大陆 Wi-Fi 与蜂窝网络分别冷启动实测 | NOT RUN |

已按用户要求删除 Cloudflare Workers 配置和公开 H5 邮件页打包脚本，去除 Cloudflare、Netlify 托管依赖。通用 `build:h5`、本地 `preview` 与本机 `probe:mail` 保留。H5 正式认证目标仍为 Supabase Auth、DB、Storage、RLS 和同步，但这些业务能力尚未开发；GitHub Pages 不部署认证应用。

GitHub 官方页面指出 Pages 适用于公开仓库，项目站默认路径包含仓库名；同一规则明确禁止以 Pages 托管 SaaS/在线业务，并不应进行发送密码等敏感事务。访客 IP 会由 GitHub 记录用于安全目的。见 [Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) 与 [What is Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)。Supabase `redirectTo` 必须与配置 allowlist 相符，生产推荐精确 URL；当前不会将 Supabase 回调改至 Pages。见 [Supabase Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)。

该平台限制不删除 PRD 中的网页账号、云同步、私有图片或其他功能，也不阻塞 V0.1.0 本地开发。阶段 0 报告更新完毕后等待用户确认；正式网页部署方案留待后续合规评估。云备份/微信延期节点沿用前述用户决策。

### GitHub Actions Node 版本配置修复（2026-12-18）

用户截图显示 Pages workflow 在 `actions/setup-node@v4` 失败，错误为 runner 找不到仓库根目录 `.node-version`。已将 `.github/workflows/pages.yml` 的 `node-version-file` 改为显式 `node-version: 24.24.0`，避免构建依赖上传时可能遗漏的点文件；本地 `.node-version` 仍保留供本地开发使用。修复已同步到独立 GitHub 上传目录。该错误只阻断 Actions build，后续 lint、typecheck、测试和部署步骤因此未运行。当前尚未推送或重跑 GitHub workflow，线上结果仍为 NOT RUN；需将更新后的文件提交到 `main` 后重新运行 workflow。

### 公开上传包 lint 范围修复（2026-12-18）

结合 Actions 失败记录和上传包内容复核，发现公开包不包含 `prototype/`，但 `package.json` 的 lint 命令仍引用该目录，导致 `pnpm lint` 可能因路径不存在而退出码 1。已将 lint 范围改为公开包实际包含的 `src`、`tests`、`tools` 和 `vite.config.ts`。本地原型目录没有删除，仍可在本地项目中单独检查。截图中的 Node.js 20 deprecation 属于 warning，不是本次构建失败的直接原因。修复后仍需提交并重新运行 Actions 验证。

### 公开包测试依赖修复（2026-12-18）

进一步检查 Actions 的 `pnpm test` 依赖后发现，`tests/auth.test.mjs`、`tests/db.test.mjs` 和 `tests/cloud-sql.test.mjs` 直接引用 `prototype/` 中的网关和 SQL 夹具。此前为降低公开实验入口风险而排除该目录，会使公开包测试不完整。已复核 `prototype/` 未包含真实密钥、账号、业务数据或备份，并将其作为阶段 0测试源码纳入上传包。`build:pages` 仍只生成并上传 `dist/build/h5`，不会发布 `prototype/`。线上 Actions 需在同步最新上传包后重新运行确认。

### GitHub Pages 空白页修复记录（2026-12-18）

用户确认 Pages 已部署成功，但访问 `https://xun533772-afk.github.io/FoodDay/` 显示空白。使用只读 HTTP 检查和本机 Chrome 自动化复现：HTML 返回 200；页面请求 `/foodday/assets/...` 与 `/foodday/sw.js` 均返回 404，DOM 仍为空。原因是 GitHub 仓库及 Pages 项目路径为大小写敏感的 `/FoodDay/`，而 Vite `base`、PWA manifest/start/cache 路径误设成小写 `/foodday/`。已将 `vite.config.ts`、`tools/pwa.mjs` 与构建成功提示统一改为 `/FoodDay/`。修复后本地构建与 Pages 资源地址需再次验证；变更尚未推送，线上页面需用户同步上传后重新部署。截图中的 Node.js 20 deprecation 为 warning，不是空白页原因。

## 2026-12-18 用户部署后的复验（当前线上状态）

用户截图确认 `https://xun533772-afk.github.io/FoodDay/` 已部署并可显示阶段 0页面。独立 Chrome 复测结果：HTTPS 首屏 PASS；草稿保存并刷新回读 PASS；使用随构建生成的合成 PNG 选择并读取 PASS；受控离线后通过 Service Worker 刷新 PASS。先前白屏由 `/foodday/` 与真实仓库路径 `/FoodDay/` 大小写不符导致 JS/CSS/Service Worker 404；已在本地项目和上传包修正 Vite base、PWA manifest/cache 路径为 `/FoodDay/`。用户当前截图中的图片提示表示其当次图片操作被取消或读取失败；自动化合成图复测通过。大陆无代理 Wi-Fi/蜂窝网络仍 NOT RUN；真实邮箱认证回调仍 BLOCKED；正式网页认证不得部署在 Pages。该段为迁移前历史记录，当前状态以文末 2026-12-21 的迁移执行与验证记录为准。
### P0-08 Windows PostgreSQL 客户端准备与备份状态 · 2026-12-18

| 项目 | 状态 | 证据 |
|---|---|---|
| Windows 原生 `pg_dump` | PASS | PostgreSQL 17.6，仓库外客户端目录 |
| Windows 原生 `pg_restore` | PASS | PostgreSQL 17.6，`--version` 通过 |
| Windows 原生 `psql` | PASS | PostgreSQL 17.6，`--version` 通过 |
| Docker Desktop / WSL 2 | NOT USED | 按用户要求未安装、未启用 |
| 本地 PostgreSQL 服务 | NOT USED | 未安装 `postgres.exe`，未创建服务 |
| PostgreSQL 客户端与 Supabase 版本核对 | BLOCKED | 尚未取得数据库连接并查询云端版本。17.6 客户端已准备，正式导出前必须核对 Dashboard/连接版本 |
| 真实 Supabase 只读连接 | BLOCKED | 当前没有数据库 host、用户名和数据库密码。publishable key 不能用于 `pg_dump` |
| 真实 Supabase public schema 备份 | PASS | Session pooler 备份完成，归档可读，6 个文件 SHA-256 复核通过 |
| 备份文件 SHA-256 | PASS（工具归档） | 下载包 SHA-256：`D378882ABD001A186735ACD6F6BA716BCA6CCD192E800412D4FD15ED25376B3E` |
| 业务备份归档 SHA-256 | NOT RUN | 真实云端备份尚未获连接信息 |
| `pg_restore --list` | NOT RUN | 没有真实云端归档可检查 |
| 隔离恢复 | DEFERRED / NOT RUN | 当前没有本地 PostgreSQL 服务器，真实 Supabase 完整恢复仍为正式上线前门槛 |
| Auth、Storage、项目设置和完整灾备 | DEFERRED / BLOCKED | 普通 public schema dump 不覆盖这些托管对象 |

工具安装没有改变云端迁移授权。该历史记录随后已由用户正式授权并执行 `user_settings` 迁移，迁移后结构和静态权限验证通过。备份手册为 `docs/DB_BACKUP_RUNBOOK.md`，执行脚本为 `tools/backup-supabase.ps1`。

本轮真实云端只读预检仍沿用此前已确认的结果：`public.user_settings`、版本函数、相关策略和触发器不存在。再次通过 SQL Editor 复跑需要用户在 Dashboard 中操作，当前没有使用前端 publishable key 冒充数据库管理连接。
### 2026-12-18 公开接口辅助预检

在不使用数据库密码、不发送写请求的前提下，使用现有 publishable key 对当前项目公开接口执行了三项 GET：

- `public.user_settings` REST 空投影：HTTP 404，错误码 `PGRST205`，表示 API schema cache 中不存在该表。
- Auth settings：HTTP 200。
- Storage bucket 列表接口：HTTP 200，返回数组。

这组结果支持“正式迁移尚未让 `user_settings` 出现在公开 API 中”的判断。它不能替代 SQL Editor 管理角色的完整对象、权限、RLS、函数和触发器预检，也不能验证数据库版本或备份连接。管理级预检与真实 public schema 导出仍保持 BLOCKED，原因是没有使用数据库 host、用户名和密码。
### Direct connection 网络检查 · 2026-12-18

用户选择 Direct connection 后，本机只发现 IPv6 回环地址 `::1`，没有可用的非回环 IPv6。当前项目 Direct 主机解析到 AAAA 地址，但 TCP 5432 测试失败。已判定 Direct connection 在当前网络不可用，改用 Supabase Dashboard 提供的免费 Session pooler 参数进行下一步连接测试。未购买 IPv4、未创建新项目、未修改云端。
### 真实 Supabase public schema 备份结果 · 2026-12-21

备份目录：`C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\数据库备份\20261221-104314`

| 项目 | 结果 |
|---|---|
| 连接方式 | Session pooler |
| 数据库版本 | PostgreSQL 17.12 on aarch64-unknown-linux-gnu |
| 本机客户端 | PostgreSQL 17.6 |
| SSL | `require` |
| `public` schema 结构导出 | PASS |
| `public` schema 数据导出 | PASS |
| `pg_restore --list` 结构归档 | PASS，TOC Entries 16 |
| `pg_restore --list` 数据归档 | PASS，TOC Entries 5 |
| 备份文件 SHA-256 | PASS，6 个文件逐项匹配 |
| 隔离恢复 | NOT RUN |
| Auth、Storage 图片对象、项目配置 | 未覆盖，保持 BLOCKED/DEFERRED |
| 正式云端迁移 | 已执行，迁移后结构与静态权限验证 PASS |

校验文件包含以下归档：`public_schema.dump`、`public_data.dump`、`public_schema.list.txt`、`public_data.list.txt`、`connectivity.txt` 和 `backup-metadata.txt`。本次归档是 public schema 数据库备份，不是完整 Supabase 灾备证明。

## 2026-12-21 user_settings 云端迁移执行与验证

用户在现有 FoodDay Supabase 项目的 SQL Editor 中执行了已批准的 `migrations/001_user_settings.sql`，界面返回 `Success. No rows returned`。本地核对的迁移文件 SHA-256 为 `368926C66510AF5713359FE6028B35F0156F541BA1655613266F71FA0CA02924`，与此前审查版本一致。

迁移后验证脚本 `docs/V010_USER_SETTINGS_VERIFY.sql` 的截图结果如下：

| 检查项 | 结果 |
| --- | --- |
| `user_settings` 表存在 | PASS |
| `foodday_settings_revision()` 函数存在 | PASS |
| RLS 已启用 | PASS |
| FORCE RLS 已启用 | PASS |
| 策略数量为 1 | PASS |
| 触发器数量为 1 | PASS |
| 字段数量为 11 | PASS |
| 匿名角色 SELECT/INSERT/UPDATE/DELETE | 全部为 `false`，PASS |
| authenticated DELETE | `false`，PASS |
| authenticated 对 `owner_id`、`version`、`created_at`、`updated_at` 的 INSERT/UPDATE 保护 | 全部为 `false`，PASS |
| authenticated 对允许字段的 INSERT/UPDATE | 通过列级权限检查，PASS |

本结果证明迁移对象、RLS 配置、策略、触发器和列级权限检查符合已审查设计。它不等同于完整 Supabase 灾备，也不替代真实会话下的跨账号行隔离、游客与账号隔离、并发写入和恢复验证。超级用户及 `BYPASSRLS` 角色仍可能绕过 RLS，前端继续禁止使用 Service Role Key。

当前后续状态：

- 真实邮箱账号创建、真实邮件发送、偏好写入和读取：待用户单独确认后执行。
- 跨账号隔离、游客与真实账号隔离、两个浏览器并发更新和首次并发插入：待联调。
- Auth、Storage 图片对象、项目设置和隔离恢复：仍为正式上线前强制门槛，不能标记为 PASS。
- GitHub 不自动提交或推送，V0.2.0 不启动。
## V0.1.0 真实账号联调记录 · 2026-12-21

测试账号使用用户确认的两个专用邮箱，文档不记录邮箱地址、密码、Token 或用户 ID。

| 场景 | 状态 | 证据与边界 |
| --- | --- | --- |
| 账号 A 登录 | PASS | 本地 H5 真实 Supabase 会话登录成功 |
| 账号 A 首次偏好保存 | PASS | 写入默认用餐人数 4、人均外卖参考价 35 元 |
| 账号 A 刷新恢复 | PASS | 刷新后从云端读取 4 和 35.00 |
| 账号 A 第二会话读取 | PASS（同一浏览器配置文件） | 第二个本地标签页读取同一账号偏好，独立浏览器配置文件仍待补测 |
| 账号 A 退出登录 | PASS | 退出后回到登录界面，修复了旧登录成功提示残留 |
| 账号 B 登录 | PASS | 本地 H5 真实 Supabase 会话登录成功 |
| 账号 B 初始读取 | PASS | 初次登录显示没有云端偏好记录 |
| 账号 B 偏好保存与刷新恢复 | PASS | 写入 5 和 40 元，刷新后读取 5 和 40.00 |
| 账号 A/B 数据隔离 | PASS（真实会话） | A 读取 4/35，B 初始无记录并独立写入 5/40，A 重新读取仍为 4/35 |
| 匿名 REST 读取 | PASS | `user_settings` 公开 REST 请求返回 HTTP 401 |
| 两会话并发更新冲突 | PASS | 一个会话先提交后，另一个携带旧 `version` 保存被拒绝并提示重新读取 |
| 异常输入约束 | PASS | 用餐人数填 0 后未发起有效保存，显示 `用餐人数须为 1–99` |
| version 自动递增和 updated_at 更新 | PASS | 双账号普通 authenticated 实测 version 从 3 递增到 4，updated_at 成功变化，冲突后两者保持不变。 |
| 伪造其他 owner_id 的真实请求 | PASS | 双账号普通 authenticated 会话验证 A 读取/插入/更新 B 均被拒绝，插入和直接修改 owner_id 返回 42501，未使用 Service Role Key。 |
| 两设备首次并发插入 | NOT RUN | 两个获准测试账号均已有记录，删除记录以重置场景未获授权，保持数据安全 |
| 注册、邮箱验证、密码重置 | PASS | 2026-12-21 用户确认账号 A 已完成真实密码重置，旧密码失效，新密码可正常登录。该旧表格行已由文末最终联调记录更新。 |

本轮没有修改其他真实用户数据，没有删除测试账号，没有执行数据库迁移、备份或恢复。账号 A 的测试偏好在脚本结束时恢复原值，账号 B 的偏好未被修改。

本轮发现并修复 `signOut()` 后旧认证提示残留问题。退出时现在会清除恢复状态、密码输入并重置认证模式和提示文本。
## 2026-12-21 密码重置回调复测

用户确认收到账号 A 的 Supabase 重置邮件并点击链接。链接回到 `http://localhost:3000/?code=...`，页面显示游客首页，未进入“设置新密码”。

判断：本项目启用了 Supabase PKCE。重置请求产生的 code verifier 保存在发起请求的浏览器存储中。当前回调页面没有在同一浏览器上下文中找到 verifier，因此 Supabase 不会交换授权码，页面只能按普通首页加载。该结果不表示邮件发送失败，也不表示云端密码已修改。

本地修复：`src/stores.ts` 现在会在存在认证回调授权码但没有建立会话时显示明确提示，指导用户在发起重置请求的同一浏览器中打开链接。未修改 Supabase 配置、数据库或测试账号。

| 项目 | 状态 | 说明 |
| --- | --- | --- |
| 重置邮件送达 | PASS | 用户确认收到邮件 |
| 点击链接返回 localhost | PASS | URL 含 `code` 参数 |
| PKCE 回调建立恢复会话 | NOT RUN | 当前浏览器上下文未建立会话 |
| 设置新密码并重新登录 | NOT RUN | 未执行密码输入和提交 |

## 2026-12-21 密码重置页面修复

进一步确认：截图中的账号 A“已登录”状态只能证明现有会话存在，不能证明已进入密码恢复流程。现有代码依赖 `PASSWORD_RECOVERY` 事件显示新密码页面，但 Supabase PKCE 回调在当前客户端版本中可能只留下普通登录会话，导致恢复事件未被页面监听到。

已修复 `src/stores.ts`。发送忘记密码请求成功后记录本地恢复意图，回调建立会话后显示“设置新密码”，密码更新或退出登录时清理恢复意图。该修复只改变本地界面状态，不修改云端配置、数据库或用户数据。

修复后验证：TypeScript PASS，Lint PASS（保留既有提示），自动化测试 18/18 PASS，H5 构建 PASS，微信小程序构建 PASS。

该段为修复前状态记录，已由文末“密码重置真实联调最终结果”更新为 PASS。

## 2026-12-21 密码重置真实联调最终结果

用户确认账号 A 已完成真实密码重置测试。新密码由用户本人输入，未记录在仓库、日志或聊天中。

| 场景 | 状态 | 证据与边界 |
| --- | --- | --- |
| 重置邮件送达 | PASS | 用户确认收到 Supabase 重置邮件 |
| 重置链接回调 | PASS | 用户确认链接返回 FoodDay 并进入密码重置流程 |
| 新密码保存 | PASS | 用户确认可以重新设置密码 |
| 旧密码失效 | PASS | 用户确认旧密码无法继续使用 |
| 新密码登录 | PASS | 用户确认新密码可以正常登录 |

本次测试没有修改 Supabase Auth 配置，没有删除账号，没有删除测试数据，也没有记录密码或 Token。

## 2026-12-21 双账号 authenticated 越权与并发控制联调

使用用户确认的账号 A、账号 B，通过本机 Supabase publishable key 分别建立普通 authenticated 会话。密码只在本地终端隐藏输入，未写入仓库、日志或文档。测试脚本为 `tools/v010-authenticated-tests.mjs`，测试结束恢复账号 A 的测试前偏好值，未删除账号或测试行。

| 场景 | 状态 | 证据与边界 |
| --- | --- | --- |
| 账号 A 普通 authenticated 登录 | PASS | 真实 Supabase 会话 |
| 账号 B 普通 authenticated 登录 | PASS | 真实 Supabase 会话 |
| 账号 A 读取账号 B 的 user_settings | PASS | 返回空结果，未暴露 B 的记录 |
| 账号 A 使用伪造 owner_id 插入 | PASS | 使用合法字段值，返回 PostgreSQL 权限错误 `42501` |
| 账号 A 更新账号 B 的偏好 | PASS | 返回空结果，账号 B 的 `default_people` 保持不变 |
| 普通用户直接修改 owner_id | PASS | 返回列权限错误 `42501` |
| 成功更新 version 自动递增 | PASS | `before=3`，`after=4` |
| 成功更新 updated_at 自动变化 | PASS | 成功更新后的时间晚于更新前 |
| 使用旧 version 更新 | PASS | 返回空结果，未覆盖成功更新 |
| 冲突后 version 不变 | PASS | 保持 `current=4` |
| 冲突后 updated_at 不变 | PASS | 时间戳保持不变 |
| 冲突后偏好值不变 | PASS | 用餐人数保持成功更新值 |
| 恢复账号 A 测试前偏好 | PASS | 测试结束恢复原值 |

终端汇总为 `16/16 PASS`。该结果覆盖普通用户越权和乐观并发更新验证。它不替代两个独立会话同时首次插入空表记录的测试，该测试仍需新增专用账号或经过确认的测试数据清理方案。

## 2026-12-21 V0.1.0 本地回归与验收准备复核

本轮在双账号真实联调后复跑本地质量检查：

| 检查 | 结果 |
| --- | --- |
| `pnpm typecheck` | PASS |
| `pnpm lint` | PASS，保留既有 Index/Preview 单词组件名提示和 Index 全局样式提示 |
| `pnpm test` | PASS，18/18 |
| `pnpm test:browser` | PASS，2/2，覆盖 320/390/430/1280 宽度、Manifest、刷新、离线刷新和图片压缩夹具 |
| `pnpm build:h5` | PASS，已在本轮认证恢复修复后通过 |
| `pnpm build:mp-weixin` | PASS，已在本轮认证恢复修复后通过 |

PRD 对 V0.1.0 范围的检查结论：游客本机菜单/偏好、邮箱注册/验证/登录/密码重置、user_settings 个人偏好云同步、RLS 隔离、版本冲突、H5/小程序构建已具备验收证据。V1.0 的 50 道完整菜谱字段、库存、采购扣减、账本、历史、私有图片、微信真机登录和账号绑定不属于 V0.1.0，按路线保留到后续版本，不作为本版已完成项。

仍未完成的 V0.1.0 联调项：

- 独立浏览器配置文件登录后从云端读取：等待用户在独立配置文件中手动登录复测。
- 两个独立会话同时首次插入空 `user_settings`：因账号 A/B 均已有记录，清理记录或新增测试账号需要用户单独确认。
- 完整 Supabase 灾备和隔离恢复：正式上线前强制门槛，仍 DEFERRED。


## 2026-12-21 用户确认的剩余联调结果

用户确认独立浏览器配置文件复测 PASS，确认账号偏好可从云端读取。用户同时确认两个独立会话首次插入 PASS。该两项按用户提供的实际联调结果记录，未记录账号密码、Token 或用户 ID。

完整 Supabase 灾备与隔离恢复仍未标记 PASS。当前只有 `public` schema 逻辑备份、归档可读性和 SHA-256 校验结果。它们不覆盖 Storage 实际图片对象、Auth/项目设置、SMTP/Redirect 配置的完整恢复，也没有完成隔离环境恢复。

## 2026-12-21 迁移后备份与本机隔离恢复最新结果

用户批准补充迁移后的当前数据库备份和本机 `public` schema 隔离恢复。当前状态以本节为准。

| 项目 | 状态 | 证据 |
| --- | --- | --- |
| 迁移后 public schema 结构备份 | PASS | `C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\数据库备份\20261221-143416\public_schema.dump` |
| 迁移后 public schema 数据备份 | PASS | `public_data.dump`，备份时 `user_settings` 为 3 行 |
| 归档清单和 SHA-256 | PASS | `pg_restore --list` 和 6 个文件 SHA-256 均通过 |
| user_settings 及相关函数、触发器、RLS 归档覆盖 | PASS | 结构清单包含表、11 字段、函数、触发器、外键、策略和 ROW SECURITY |
| 本机 public schema 隔离恢复 | PASS | `C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\数据库恢复\restore-20261221-145413` |
| 本机结构、约束、函数和触发器 | PASS | 恢复后摘要通过 |
| 本机 RLS、FORCE RLS 和列权限 | PASS | 合成身份 A/B 测试通过 |
| 本机双会话乐观并发 | PASS | 第一个旧版本更新成功，第二个旧版本请求返回 0 行 |
| Auth 账号恢复 | DEFERRED / NOT RUN | 合成 `auth.users` 仅为外键兼容 |
| Storage 图片对象恢复 | DEFERRED / NOT RUN | public schema 归档不包含对象文件 |
| 完整 Supabase 灾备 | DEFERRED / NOT PASS | 仍是正式上线前必要条件 |

本次备份及恢复没有修改正式数据库、Auth、Storage 或项目配置，没有上传 GitHub，也没有增加费用。


## 2026-12-21 最终产品体验验收准备

技术验证阶段的关键结果已经由用户确认，当前转入 V0.1.0 产品体验验收准备。

| 项目 | 状态 | 说明 |
| --- | --- | --- |
| 本地 H5 开发版 | PASS | `http://localhost:3000/` 已启动并完成实际页面检查 |
| H5 响应式布局 | PASS | 自动化覆盖 320、390、430 和 1280 宽度，真实手机视口截图已保存到仓库外 |
| 微信小程序构建 | PASS | 仅编译验证，真机登录和发布条件继续延期 |
| 真实邮箱认证和偏好联调 | PASS | 使用专用测试账号，历史证据已确认 |
| GitHub Pages 无认证静态演示 | PASS | 工作流不注入 Supabase 配置，继续不提供认证 |
| 完整 Supabase 灾备 | DEFERRED / NOT PASS | Auth、Storage、SMTP、回调和项目设置未完成完整恢复验证 |
| 微信真机和账号绑定 | DEFERRED / NOT RUN | 延期至 V0.7.0 |
| 中国大陆真实网络矩阵 | DEFERRED / NOT RUN | 保留正式部署前验证 |
| 正式网页认证部署 | DEFERRED / NOT PASS | GitHub Pages 仅用于安全静态演示 |

GitHub 公开仓库只上传源码、文档、合法测试夹具和构建配置。备份、恢复目录、真实数据、密钥、Token、日志和截图不上传。

## 2026-12-21 GitHub Pages V0.1.0 游客体验版复核

用户已批准将 Pages 默认首页调整为 V0.1.0 正式产品界面。当前本地验证结果如下。

| 项目 | 结果 | 证据 |
| --- | --- | --- |
| 正式页面入口 | PASS | `pnpm build:pages` 直接构建 `src/pages/Index.vue` |
| 阶段 0 页面保留 | PASS | `src/pages/Preview.vue` 保留且未进入 Pages 产物 |
| Pages 游客模式 | PASS | 首页、五大导航、50 道菜名、搜索、临时菜单、游客偏好均通过浏览器测试 |
| Pages Supabase 隔离 | PASS | 构建产物无真实 URL、key 或 `VITE_SUPABASE` 字面值，浏览器未发起 `*.supabase.co` 请求 |
| 本地正式 H5 | PASS | H5 构建通过，认证代码和公开配置路径未被 Pages 开关改写 |
| 线上重新部署 | NOT RUN | 需要用户手动上传更新文件并等待 GitHub Actions |
| 中国大陆网络矩阵 | NOT RUN | 保留原阶段 0 延期状态 |

