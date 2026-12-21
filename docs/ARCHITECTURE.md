# 3. 技术架构与安全

## 3.1 技术栈与代码职责
固定方向为 Uni-app + Vue 3 + TypeScript + Supabase。Pinia 保存临时UI状态与菜单；跨端核心业务逻辑为独立纯 TypeScript 模块，使用 Vitest 或等价工具单测。Supabase PostgreSQL 保存云业务数据，Auth 管邮箱身份，Storage 管私有图片，数据库 RPC/Edge Functions 处理原子事务与微信登录。优先使用操作后同步和进入页面/下拉刷新；不用长连接做实时同步、不接付费 API。两个端共享同一套业务规则和数据库，不要求同一套 DOM 或无差别 API。

| 层 | 责任 |
| --- | --- |
| pages / components | 界面和交互，微信及H5差异布局，空错态 |
| stores | 会话、任务草稿、分页状态；不以本地缓存充当云端真值 |
| domain | 单位、份量、采购合并、推荐、批次分配与费用计算的纯逻辑 |
| services | 接口、错误规范、幂等键、DTO、同步；无前端敏感密钥 |
| adapters/h5 | 网页请求、Auth会话、文件选择/压缩、PWA缓存、下载 |
| adapters/wechat | uni.request/wx.login/上传分享、本地缓存、平台兼容 |
| supabase/migrations | SQL模式、RLS、RPC、索引、数据迁移 |
| supabase/functions | 微信服务端交换、绑定、私有分享/导入等需要服务权限的接口 |

小程序需处理 API、SDK、路由、文件/图片、分享、环境变量差异。阶段0必须分别构建 H5 和 mp-weixin；验证能传递有效会话、到达服务端和数据库。PWA 必须验证 manifest、HTTPS、图标、service worker、缓存版本与更新；移动浏览器支持情况不同，不承诺所有设备可安装。

## 3.2 认证方案及发布阻塞
网页支持邮箱密码注册/验证、登录、密码重置；小程序支持微信及邮箱登录。微信端 wx.login 产生短时 code，服务端交换微信身份，校验 AppID 对应身份后建立与统一 user_id 对应的可信会话；AppSecret、session_key 不下发、不写日志、不进仓库。微信登录不是 Supabase Auth 开箱即用的普通 OAuth，阶段0必须实现最小安全认证原型，验证签发/校验/刷新/撤销、RLS 与 user_id 对应关系，不能自行把 OpenID 当 token 或让前端指定身份。优先选择官方支持的认证衔接方式；若不能安全获得受支持的用户会话，可评估受信任服务端认证网关，所有访问均逐请求校验服务器签名及用户归属。不可在客户端使用 service role 或自造未校验 JWT。不得仅靠前端登录态实现数据隔离；若免费原型失败，微信端发布阻塞，先保留网页邮箱认证。

账号绑定显式确认并验证双方所有权；微信身份以 appid+openid 唯一映射到稳定内部用户，必要时用已验证的 unionid，绝不凭昵称/头像/自报邮箱合并。重复注册双方已有数据时不自动合并；提示冲突，先完成安全的数据迁移设计和用户确认。网页第一版不支持微信扫码登录。邮箱认证必须配置有合规免费额度的自定义 SMTP，验证好友邮箱注册、邮件验证、找回密码、重定向 allowlist 及速率限制；若无法找到免费且可靠的发件方式，开放注册暂缓，不关闭验证来绕过。游客草稿登录后可预览并确认导入；退出登录清理该账号缓存，隔离下一账号。

## 3.3 权限、安全与隐私
公开仓库只含源码、合法种子、迁移及测试数据。客户端仅允许公开的 Supabase URL 和 publishable/anon key（前提 RLS 与最小授权生效）；service_role、DB 密码、SMTP 凭证、微信密钥只通过服务端 secrets 注入；.env.example 使用占位符，禁止真实 .env、转储、媒体私料、日志 tokens、生产数据入仓。CI 日志不输出秘密；发现泄漏立即停用/轮换并评估历史及访问痕迹。

所有私人表启用 RLS，SELECT/INSERT/UPDATE/DELETE 均校验 auth.uid 与 owner_id；子表必须校验父记录归属及同 owner，不能传任意 owner 参数。系统菜谱允许只读；确权内容才可通过分享受控接口返回。普通用户不得直接更新库存余额、流水和账本等事务性数据；RPC 最小授权并固定 search_path，服务端仍校验用户、来源、数值和状态。服务角色仅在必要接口使用，禁止把未经校验的 user_id 或过滤参数传入高权限查询。匿名用户只读公开种子与有效分享的最小内容。Storage 私有桶按 user_id 路径校验，签名URL短期有效；分享图片仅限授权内容。上传验证实际MIME、大小、扩展名、压缩，去除定位等元数据；更换/删除图片执行引用检查后清理。帐号退出、注销和撤销会话应清除访问权限；提供隐私告知、用户主动导出和注销删个人数据，分享失效。不得公开邮件、账单、库存或做饭记录。

## 3.4 同步与离线
服务端是正式数据权威。成功写入后刷新相关资源；进入页面刷新、手动刷新，显示最后同步时间、错误及重试。每次正式更新携带实体 version 或 updated_at 校验；并发冲突返回明确错误、加载最新数据、保留用户输入，并由用户解决，不无条件 last-write-wins。库存与成本使用事务及行锁或等价并发控制，防超扣、双写。跨端草稿有本地UUID、版本与用户/游客隔离；登录时预览，重新联网后按版本合并/另存，不覆盖其他端。只支持离线查看已缓存菜谱、保存点菜草稿；账本与库存的正式写入需联网。加载失败不得显示错误的成功信息或清除待提交输入。实现限量缓存与版本失效，默认不把敏感账本数据作为离线公共缓存。

## 3.5 图片资源
系统50道图片可放静态资源或合法免费静态托管；不能全塞进微信主包导致超限，阶段0验证实际包体和分包/远程资源策略及合法域名。自定义菜谱每道一张封面，客户端目标100–300KB（建议最长边1200px），服务端建议上限1MB；可调整便于免费。文件类型仅允许安全的栅格图，私有存储；存储80%软提醒，接近免费上限限制上传并提供删除/导出，不自动付费。初始种子使用授权数据与素材，不用无许可图片；图片失效回退占位。

## 3.6 建议仓库结构
根目录：README.md、AGENTS.md、CHANGELOG.md、package.json、锁文件、.env.example、.gitignore。
src/：pages、components、stores、domain、services、adapters、static、pages.json、manifest.json（具体按脚手架）。
supabase/：migrations、functions、seed.sql。data/：recipes、ingredients、nutrition、licenses。tests/：unit、integration、e2e、fixtures。docs/：PRD、BUSINESS_RULES、ARCHITECTURE、DATABASE、DEPLOYMENT、TASKS、TESTING，外加技术验证报告和开发日志。锁定依赖版本；构建命令以实测为准，文档记录 Node/包管理器/微信工具版本。
## 3.7 阶段 0 原型 · 2026-12-17

双端共用 `src/services/probe.ts` 和 `uni.request` 探测 Auth 公开设置，避免当前阶段引入完整 SDK 和业务状态。PWA 在 H5 构建后生成。服务端独立实验签名会话仅供网关校验，不可直接当 Supabase JWT。认证提供方使用隔离夹具。正式会话衔接和身份持久化见 [验证报告](TECH_VALIDATION.md)。

真实 H5 联调已验证 `uni.request` 读取项目 Auth 设置，未验证登录会话或微信真机。

`tools/mail-probe.mjs` 在回环地址提供 `prototype/mail.html` 和 `prototype/mail.js`。实验页使用浏览器直连 Auth 和 PKCE 回调，不接入正式产品或双端构建。

## V0.1.0 本地迁移边界 · 2026-12-18

`user_settings` 迁移方案见 [V0.1.0 user_settings 迁移方案](V010_USER_SETTINGS_MIGRATION_PLAN.md)。迁移 SQL 已在唯一 Supabase 项目执行，真实用户 RLS 和双账号偏好联调已通过。云端 Auth/Storage 完整备份、隔离恢复和首次并发插入仍按单独门槛保持 NOT RUN/DEFERRED。GitHub Pages 构建使用阶段 0 Preview 入口，避免公开产物包含认证页面。
