# V0.1.0 `user_settings` 手动执行记录

状态：已执行正式迁移并完成迁移后结构/静态权限验证。真实账号联调仍需单独确认。

## 执行前核对

- 目标项目：FoodDay，项目 ref 应为 `<project-ref>`。
- 备份目录：`C:\Users\EDY\Documents\APP\FoodDay\本地支持资料\数据库备份\20261221-104314`。
- 备份时间：2026-12-21 10:44:17 +08:00。
- 迁移文件：`migrations/001_user_settings.sql`。
- 迁移文件 SHA-256：`368926C66510AF5713359FE6028B35F0156F541BA1655613266F71FA0CA02924`。
- 备份后没有已知数据库变更。若用户在备份后通过其他窗口执行过数据库变更，应重新备份或停止执行。

## 执行顺序

1. Supabase Dashboard 进入 FoodDay 项目。
2. 打开 SQL Editor，点击 New query。
3. 先只执行只读预检 SQL。
4. 只有预检确认对象不存在时，打开新的 query，粘贴 `migrations/001_user_settings.sql` 全文并执行一次。
5. 保存执行时间、结果和错误信息。
6. 新建 query，粘贴 `docs/V010_USER_SETTINGS_VERIFY.sql` 全文并执行。
7. 验证结果全部符合预期后，才进行真实账号联调。联调需要用户另行确认真实账号、邮件和测试数据。

不要重复执行迁移文件。迁移失败时停止并保存错误，不自行 DROP、DELETE、TRUNCATE 或回滚。
### 迁移前预检 SQL 修正 · 2026-12-21

发现原预检在目标表不存在时仍对 `'public.user_settings'::regclass` 做强制类型转换，导致 `42P01 relation does not exist`。该错误来自预检写法，不代表迁移已经执行，也没有产生云端写入。

已将预检和验证文件中的对象引用改为 `to_regclass('public.user_settings')`。表不存在时，触发器计数会安全返回 0，后续迁移后对象查询仍可正常工作。

### 迁移后验证记录 · 2026-12-21

- SQL Editor 执行结果：`Success. No rows returned`。
- `user_settings` 表、11 个字段、函数、RLS、FORCE RLS、1 条策略和 1 个触发器：PASS。
- 匿名四项表级权限：全部 `false`。
- authenticated DELETE 及 `owner_id`、`version`、`created_at`、`updated_at` 的列级写入：均受保护。
- 不重复执行迁移，不执行回滚，不执行恢复。
- 真实账号和业务数据联调需要另行确认。

