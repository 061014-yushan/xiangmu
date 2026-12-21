# Supabase 线上部署说明（Edge Function `api`）

线上项目：`xvniexajqbvmywtkqtqo`（Tokyo）

| 项目 | 地址 / 说明 |
|---|---|
| API 基地址 | `https://xvniexajqbvmywtkqtqo.supabase.co/functions/v1/api` |
| Edge Function 源码 | `supabase/functions/api/index.ts`（单文件，与本地 Express 后端接口完全对齐） |
| 图片存储桶 | 公开桶 `files`，文件位于 `files/uploads/` |
| 图片公网前缀 | `https://xvniexajqbvmywtkqtqo.supabase.co/storage/v1/object/public/files/uploads/` |

> 前端请求路径自带 `/api/xxx`，所以前端环境变量 `VITE_API_BASE_URL` 只写到 `.../functions/v1`，
> 最终拼出 `.../functions/v1/api/animals`。

---

## 一、部署 Edge Function（在 Supabase 控制台操作，约 2 分钟）

> **0. 先建「关注 / 私信」新表（首次启用该功能必做）**
> 打开 <https://supabase.com/dashboard/project/xvniexajqbvmywtkqtqo/sql/new>，把仓库 `db/supabase_follow_messages.sql` 全文粘贴执行一次。
> 会新建 `public.follows`（关注关系）与 `public.messages`（私信）两张表并开启 RLS。脚本可重复执行。
> **务必先执行 SQL 再部署新版 Edge Function**：新版 `/users/:id/profile` 会读取关注数，缺表会导致主页接口报错。

1. 打开 <https://supabase.com/dashboard/project/xvniexajqbvmywtkqtqo/functions>，点击 `api` 函数。
2. 进入代码编辑页（**Code** 标签；若找不到 `api`，用 **Deploy a new function → Via Editor** 新建，名称填 `api`）。
3. 用仓库里的 `supabase/functions/api/index.ts` **全文覆盖**编辑器中的 `index.ts`，保存。
4. 确认函数的 **Enforce JWT Verification（verify_jwt）保持关闭**（函数自己校验应用 JWT，网关不能再拦一次）。
5. 点击 **Deploy**，等待约 10–30 秒。

**可选 CLI 方式**（需已登录 Supabase CLI 或提供 `SUPABASE_ACCESS_TOKEN`）：

```bash
npx supabase functions deploy api --project-ref xvniexajqbvmywtkqtqo --no-verify-jwt
```

**环境变量**：Supabase 托管环境会自动注入 `SUPABASE_URL` 与 `SUPABASE_SERVICE_ROLE_KEY`（新密钥体系下为 `SUPABASE_SECRET_KEY`），正常无需手填。
若部署后任何接口都返回 500「服务器错误」或「服务端未配置数据库密钥」，到
**Project Settings → Edge Functions → Secrets** 新增 `SUPABASE_SECRET_KEY`（值为项目的 `sb_secret_...` 密钥）后重新部署即可。
可选：新增 `APP_JWT_SECRET` 自定义登录签名密钥（不设置则使用代码内默认值）。

---

## 二、部署后自检

```bash
BASE=https://xvniexajqbvmywtkqtqo.supabase.co/functions/v1/api

# 1. 健康检查（应为 {"code":0,...}）
curl -s $BASE/health

# 2. 根路径会返回 API 信息（旧版这里是 404）
curl -s $BASE/

# 3. 列表里的图片应是 Storage 绝对地址，而不是 /uploads/xxx
curl -s "$BASE/animals?pageSize=1"

# 4. 旧相对路径兼容：302 跳转到 Storage 公网地址
curl -sI $BASE/uploads/seed-cat.png

# 5. 管理员登录（演示账号）
curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"Admin@123"}'
```

注意：重新部署后，之前签发的登录 token 会失效（签名密钥与此前部署不同），浏览器重新登录一次即可。

---

## 三、新版函数做了哪些调整

- **v2.1.0 关注与私信**（依赖 `db/supabase_follow_messages.sql`）：新增 `follows`、`messages` 表；新增 `POST/DELETE /users/:id/follow`、`GET /users/:id/followers|following`、`GET /users/me/following-ids`、`GET /messages/unread|conversations|with/:id`、`POST /messages`；`GET /users/:id/profile` 增加 `followers / following / follow` 字段。规则：关注对方后才能发私信；对方回关前最多 1 条（403 + `limitReached`），互关后不限；取关后若不再是互关，恢复 1 条限制且历史已发条数不清零。
- **接口全覆盖**：`/auth`、`/animals`、`/animals/meta/summary`、`/applications`、`/followups`、`/users`、`/stats`、`/community`、`/updates`、`/activities`、`/org-cert`、`/rescue-records`、`/videos`、`/upload`、`/health` 与本地 Express 后端行为一致（含权限、实名校验、错误文案、分页）。
- **图片统一转绝对地址**：所有返回数据中的 `cover_image`、`image_path`、`animal_cover`、`cover`、`covers`、`cover_images` 会由统一出口把 `/uploads/xxx` 转成 `https://.../storage/v1/object/public/files/uploads/xxx`。
- **上传写入 Storage**：`POST /upload` 需登录 + 实名，校验图片类型与 5MB 限制，写入公开桶 `files/uploads/`，返回 `{ url: 绝对地址, path: '/uploads/xxx' }`；数据库里统一保存为 `/uploads/xxx` 相对路径，读取时再转绝对地址。
- **兼容历史相对路径**：`GET /uploads/:name` 302 跳转到 Storage 公网地址。
- **统计数字**：`pending_count`、`totalAnimals`、`heat` 等计数改为数字类型（原部署为字符串）。
- **JWT**：HS256、7 天有效期，密钥 `APP_JWT_SECRET`（默认 `straypet_dev_secret_change_me`）。
- **时间**：统一北京时间（UTC+8），与数据库默认 `now() + 08:00` 对齐。
- **路由兼容**：`/functions/v1/api/animals`、`/api/animals`、`/animals` 三种前缀都能正确解析。

---

## 四、前端上线（静态托管）

```bash
cd frontend
cp .env.production.example .env.production   # 内含 VITE_API_BASE_URL=.../functions/v1
npm run build                                 # 产物在 frontend/dist
```

把 `frontend/dist` 部署到任意静态托管（Vercel / Netlify / Cloudflare Pages / 自己的服务器）即可。

- 前端写死的几张图（`topic-exotic.jpg`、`community-cat/dog/rabbit.jpg`）已通过 `frontend/src/utils/assets.js` 的 `assetUrl()` 按 `VITE_API_BASE_URL` 的域名自动映射到 Storage 公网地址；未设置该变量（本地 / 单端口部署）时保持 `/uploads/...` 相对路径不变。
- 单独部署前端时，作为静态托管 SPA 需要把未知路径回退到 `index.html`（Vue Router history 模式）。

---

## 五、已完成 / 待你完成

**已完成（本地用 Deno 运行新版函数直连线上数据库实测）**

- 41 个只读接口与旧线上版本逐条比对通过（差异仅为本次有意调整：图片绝对地址、数字类型）。
- 70 项读写全流程断言全部通过：注册 / 实名（含身份证复用）/ 登录、上传并公网访问、发帖 / 评论 / 点赞 / 删评、毛孩日记、救助登记（新建与追加）、动物增改删、领养申请提交 / 取消 / 驳回 / 通过（自动生成回访）、回访处理、机构认证申请 / 审核 / 发布机构动态、用户禁用、统计看板、CORS 预检、404 等。
- 测试数据已全部清理：线上各表数量与部署前一致（users 4、animals 10、posts 5、post_comments 7、updates 9、activities 5、rescue_records 7、adoption_applications 2、followups 1、org_certifications 2），Storage `files/uploads` 仍为原有 24 个文件。

**需要你操作**

1. 按上文「一」把 `supabase/functions/api/index.ts` 粘贴部署到 Supabase（我这边没有控制台登录态 / Supabase PAT，无法代部署）。
2. 部署后跑一下「二」的自检命令（或告诉我已完成，我来逐项验证线上）。
3. 前端静态托管上线（如果需要我来配，提供托管平台即可）。
4. 安全提醒：此前在对话里出现过 Supabase secret key 与 GitHub PAT，如尚未失效建议轮换，新密钥不要再发到聊天里。
