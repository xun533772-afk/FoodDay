# 4. 数据库设计方向

## 4.1 数据模型约定
以下为候选逻辑模型，不是已经执行的 SQL。Codex 在阶段0确认认证和部署后实现迁移；如有调整，记录设计差异、理由和测试，保持产品规则。PostgreSQL 主键建议 UUID；私人表 owner_id 关联稳定账号；created_at、updated_at 使用 timestamptz，业务日期 date + timezone，version 为正整数。货币默认 CNY，分整数或 numeric 精确类型；数量 numeric(14,3) 或经测试调整，单价高精度 numeric，禁止浮点运算金额；unknown 使用 NULL 与 cost_status（actual/estimated/unknown/partial），不得用0掩盖未知。系统种子有固定ID、数据版本。软删除、撤销标志及操作日志确保历史可追溯。所有关联需防跨租户，复合外键或服务端约束检验 owner 一致。

## 4.2 数据表与关键字段
| 模块 / 表 | 关键字段与关系 |
| --- | --- |
| profiles | id＝统一用户ID；nickname，avatar；关联已验证身份 |
| user_settings | owner_id唯一；default_people，appetite，takeaway_per_person，utility_enabled/amount，auto_stock，stock_first，expiry_days，timezone |
| wechat_identities | appid+openid唯一，统一user_id；服务端专用；无session_key明文；绑定/解绑时间 |
| ingredients | id，scope，owner_id（公共可空），canonical_name，category，base_unit，nutrition_ref，pantry_default |
| ingredient_aliases | ingredient_id，alias，scope；标准化名称、别名去重 |
| recipes | id，scope（public/private），owner_id，source_recipe_id，name，cover_path，description，category，base_servings，minutes，difficulty，steps（有序结构），takeaway_reference，nutrition_source，seed_version，archived_at |
| recipe_ingredients | recipe_id，ingredient_id，quantity，unit，scaling_rule，is_seasoning，note，display_order；兼容非精确适量 |
| recipe_tags | recipe_id，tag；多标签唯一；减脂专区筛选 |
| favorites | owner_id，recipe_id；组合唯一 |
| meal_plans | owner_id，meal_date，meal_type，people，appetite_factor，status，version，client_uuid |
| meal_plan_items | meal_plan_id，recipe_id，portion_factor，overrides，plan_snapshot；同一菜在同任务唯一 |
| shopping_lists | owner_id，meal_plan_id（可空），status，inventory_deduct_enabled，version |
| shopping_list_items | list_id，ingredient_id，unit，required_qty，available_qty_snapshot，suggested_qty，manual_qty，confirmed_qty，checked；无法换算的独立项 |
| purchases | owner_id，business_date，time_zone，mode，total_cents nullable，unallocated_cents，note，status，client_operation_id |
| purchase_items | purchase_id，ingredient_id，purchased_qty，unit，amount_cents nullable，cost_status，shopping_item_id（可空） |
| purchase_refunds | purchase_id，purchase_item_id（可空），refund_date，amount_cents，returned_qty，reason，operation_id |
| inventory_batches | owner_id，ingredient_id，purchase_item_id或手动来源，initial_qty，remaining_qty，unit，unit_cost，cost_status，expiry_date，stored_at，location，status，version |
| pantry_items | owner_id，ingredient_id；mode（state/exact），state（available/low/out），version |
| inventory_movements | owner_id，batch_id，movement_type，signed_qty，business_date，operation_id，source_id/type，cost_snapshot，reverses_id；不可任意改写 |
| cooking_records | owner_id，meal_plan_id可空且有效完成唯一，meal_date，meal_type，people，cost_status，food_cost_cents，utility_cents，comparison_method，takeaway_cents，savings_cents nullable，snapshot，status |
| cooking_record_items | cooking_id，recipe_id（可保留历史标识），recipe_snapshot，actual_portion，cost_snapshot，nutrition_snapshot；菜品次数据此计算 |
| cooking_consumptions | cooking_item_id，ingredient_id，batch_id可空，actual_qty，unit，cost_cents nullable，cost_source，movement_id可空，estimated_source_ref |
| shares | owner_id，type（recipe/menu），source_id，token_hash唯一，allowed_snapshot，expires_at可选，revoked_at；仅受控读取 |
| operation_requests | owner_id，operation_type，idempotency_key，payload_hash，result_reference，status；唯一(owner_id, operation_type, key) |
| audit_events | owner_id，action，entity_type/id，before/after必要快照，operation_id，actor，timestamp；限制权限和敏感数据 |
| nutrition_reference | ingredient_id或独立成分ID，per_100g 能量及宏量数据，source/version，edible_basis，许可，缺失标识 |

建议库存流水类型：purchase_in、manual_in、manual_adjust、consume、discard、return、reversal；变动数量非零，余额不可为负。调味料状态不伪造数量；正式余额和流水必须一致。用户数据不可混入公开种子。外卖价格与成本分开保存；预估和未知成本不能用于不完整的节省合计。统计通过安全视图/RPC按用户和业务日期生成，不每月复制账本。视图不得绕过RLS；如使用 security_invoker 或 RPC 需实测。

## 4.3 关键关系
采购账单1:N采购明细 → 每明细可建立一到多批次库存 → 批次1:N库存流水；一条做饭消耗可定位原批次、关联负向流水。用餐任务1:N选菜、1:N采购清单（可按设计一张活跃单）、0:1有效做饭记录；餐次1:N菜品快照、菜品1:N消耗。退款与采购记录绑定。菜单分享仅复制选择及可公开快照，不含库存、账本或用户私密标记。更新/删除菜谱不可级联删除历史消耗和菜品次数。

## 4.4 原子事务与服务接口（候选）
| 操作 | 事务检查及效果 |
| --- | --- |
| confirm_purchase | 验证 owner、幂等键、清单版本和采购数量；一次提交账单/单项/批次/流水/已采购状态；重复返回原结果 |
| update_purchase / refund_purchase | 预览数量金额、关联批次已用量和成本；锁定记录；校验可逆，生成冲正/退款，更新依赖或阻止 |
| adjust_inventory / discard_inventory | 校验批次归属、单位、剩余；记录调整/丢弃流水和损耗快照 |
| complete_meal | 校验任务状态和版本；锁定可用批次并重新分配；确认缺额政策；写餐次/菜品/消耗/库存/幂等结果；同事务完成 |
| revise_cooking / void_cooking | 预览影响；按原流水冲正；锁定并校验后续依赖；原子地重新分配或撤销；更新历史统计 |
| get_ledger_summary | 认证用户 + 业务日期范围；提供已知/估算金额、未知数、比较覆盖率、分类/明细 |
| import_backup | 校验版本、归属、唯一ID、依赖、金额范围；预览冲突；原子导入业务数据；大量文件按安全分批可回滚设计 |
| create_share / revoke_share / resolve_share | 非公开原始对象权限；随机高熵令牌，仅存哈希；验证有效期/撤销；返回主动允许的快照 |

服务事务需在 PostgreSQL 函数内或真正数据库事务内完成；不能靠前端按顺序多次请求模拟原子性。幂等键应在请求发起前持久化，成功后记录结果；同一键不同payload拒绝；超时可查询结果并重试。锁顺序按批次稳定排序，避免死锁；处理冲突并明确重试提示。历史更正须限制删除已被后续业务依赖的批次，不产生负余额。金额分摊总和与账单一致（可保留未分配金额）；允许未知但明确。

## 4.5 权限、索引、备份、迁移
索引候选：owner_id+business_date/meal_date；owner_id+ingredient_id+expiry_date+stored_at（可用批次）；owner_id+status；meal_plan_id、purchase_id、batch_id、cooking_id、recipe_id外键；食材别名规范化、菜单/收藏唯一索引、分享/幂等唯一。RLS及Storage规则写入迁移并测试匿名/他人/所有者访问；服务函数只授予所需角色，检查跨用户外键注入。统计查询按期间分页/限制。数据备份不依赖付费自动备份；正式升级前做加密/私密本地备份并验证恢复；对象文件、Auth身份与配置另核对，普通数据库dump不是完整灾备。唯一云项目禁止在生产执行 reset/seed 覆盖；迁移本地验证，再用户确认目标环境、范围、备份后按顺序应用。追加迁移不编辑已部署旧迁移，优先向后兼容、准备回滚/前滚策略；不得在无恢复方案时执行破坏性SQL。
## 4.6 阶段 0 实际数据库范围 · 2026-12-17

正式数据库迁移为空。`prototype/fixture.sql` 和 `prototype/add-column.sql` 仅供 `tests/db.test.mjs` 在全新 PGlite 内存实例执行。测试角色和 auth.uid 替身不适用于正式 Supabase。测试覆盖 RLS、函数回滚、追加列和恢复后的权限，真实服务与私有对象待验证。见 [验证报告](TECH_VALIDATION.md)。

既有项目只读补测收到 PostgREST 的 PGRST205 响应。未在云端创建本地实验表或执行迁移。

邮件实验不执行 SQL。用户自行点击真实注册会创建 Auth 用户，成功重置会改变测试账号密码。

阶段 0 临时验证的授权仅包括一个探测表、四条 RLS 策略、一个回滚函数、双账号测试与本次清理。执行前按[操作顺序](TECH_VALIDATION.md#云端验证操作顺序)核对目标、对象是否重名及账号条件。该脚本不进入正式迁移。已在唯一云项目用真实独立账号执行，RLS、回滚及行清理 PASS，管理端确认表为空后，项目所有者执行经核对的保护事务。独立只读复查确认本次表和函数不存在，4 条附属策略全部移除；未删除 Auth 测试账号、未执行正式迁移。

### 阶段 0 真实备份恢复验收

1. 在导出前确定允许的范围、保管位置与恢复目标。备份保存至仓库外的私密加密目录，禁用公开同步。核对源数据库版本、扩展、角色、schema、表行数及策略数量。记录工具版本、时间、范围和排除项，报告不写账号、连接串或实际数据。
2. 按 [Supabase 备份说明](https://supabase.com/docs/guides/platform/backups)分别核对角色、结构和数据导出，查看工具对托管 schema、Auth 身份及自定义触发器的处理。另核对 Storage 实际对象和元数据、认证及回调配置。若有排除项，列为缺口。对备份文件在本机计算 SHA-256，恢复前复核。校验失败即停止。
3. 在兼容的全新本机隔离实例恢复。核对目标指向本机且空库，关闭外发邮件、定时任务和外部回调，按版本对应的官方恢复顺序导入。禁止把云连接用作恢复目标。记录每步错误并在首次错误处停止。
4. 比较恢复前后对象清单、行数、约束、权限、RLS、函数及文件摘要。用受控测试身份复验账号隔离、回滚和登录。任何未覆盖项标 BLOCKED，恢复结果有差异标 FAIL。报告只留脱敏结果，备份保留与清理由所有者管理。

P0-08 原生 PostgreSQL 的合成数据验证已通过。各类对象的导出范围、恢复顺序、权限复测及托管服务限制见[分项恢复手册](PHASE0_RECOVERY.md)。实际 public 与受管对象仍需单独验证。


## 阶段 0 最新备份节点 · 2026-12-18

用户接受既有本地 PostgreSQL 合成数据加密恢复演练；Docker Desktop 与 WSL 2 不再是 V0.1.0 开发前置。真实 Supabase 完整备份及隔离恢复改为正式上线前强制门槛，当前为 DEFERRED/NOT RUN。未来必须分项验证结构/迁移、业务数据及关系、Auth 账号与身份映射、Storage 图片对象、RLS/Storage 策略及必要的 Auth/项目配置。普通 PostgreSQL dump 不涵盖全部受管对象或邮件/登录配置，不能标作完整备份。当前未授权云端导出及数据库修改，禁止执行。