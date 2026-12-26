# 毛孩之家 · 宠物救助与领养平台

面向社区「宠物发现 / 转让 → 救助 → 建档 → 领养 → 回访」全流程的协同管理 Web 应用，覆盖「街角守望 / 宠爱接力 / 异宠守护」三大守护专题。
用一条可追溯的记录，替代散落在微信群 / 朋友圈里的无序信息。

## 技术栈

| 层 | 选型 |
|---|---|
| 前端 | Vue 3 + Vite + Vue Router + Pinia + Axios，响应式 |
| 后端 | Node.js + Express + JWT（jsonwebtoken）+ bcryptjs |
| 数据库 | SQLite（Node 内置 node:sqlite），含主键、外键、联合索引与部分唯一索引 |

## 功能

- **居民 / 领养人（user）**：浏览与搜索流浪动物、查看详情、提交领养申请、查看我的申请、取消待审核申请。
- **志愿者（volunteer）**：居民全部权限 + 救助登记（可为新动物建档并写首条救助记录）、查看我的救助记录、处理分配给自己的回访。
- **管理员（admin）**：动物档案增删改查与状态流转、领养申请审核（通过 / 驳回）、回访管理、用户管理、统计看板、**机构认证审核**。
- **企业 / 机构认证**：任何用手机号注册且已实名的账号，都可在个人中心（我的主页）申请「企业号」，填写机构名称、统一社会信用代码、联系人、地址与资质说明，由管理员审核；通过后获得救助中心动态发布权限。
- **救助中心动态（机构专属内容）**：认证机构（及志愿者 / 管理员）在守护驿站的「救助日记 → 救助中心动态」中发布时，除宠物近照外还可填写宠物称呼、病况、救助进展与体检记录（疫苗、感冒 / 呼吸道、整体健康、具体异常项如缺钙 / 猫藓），并以结构化体检卡片展示。
- **社区与内容（公开浏览）**：实名认证后发布社区动态（标签自动分类 / 图片识别分类）、评论、点赞；救助日记分「救助中心动态 / 领养人分享」两窗（已并入守护驿站）。
- **救助登记**：实名用户可为新动物建档或追加救助记录，支持上传**现场照片**（作为动物封面与救助时间线图片）；表单只要求客观描述所见状况，病因 / 健康状况与救助阶段由机构复核，普通居民登记一律从「待救助」开始。
- **社区评论**：每条评论可点赞 / 取消点赞（一人一赞），按「点赞热度 + 时间衰减」排序——新评论与高赞评论靠前，久无互动的新评论逐渐下沉；删除需文字按钮 + 居中确认弹窗，且仅作者本人可删。
- **爱心活动**：首页与 `/activities` 以推文式卡片展示活动链接，点进 `/activities/:id` 看完整详情（时间、地点、主办方、正文、相关活动）。
- **守护驿站（专题 + 救助日记）**：顶部导航 `/topics`「守护驿站」下分「街角守望（流浪宠物）/ 宠爱接力（家养宠物转让）/ 异宠守护（家养异宠，如守宫缺钙、卡皮巴拉）」三小类；页面顶部用「未救助 / 救助中 / 待领养 / 已领养」数据卡片直观展示数量（可点击筛选），下方分「毛孩档案」与「救助日记（救助中心动态 / 领养人分享）」两栏，专题筛选同步作用于两栏。原「毛孩日记」独立页面已并入，旧链接 `/updates` 自动跳到 `/topics?tab=diary`。
- **领养窗口分类**：领养列表按「流浪领养 / 转让领养」分类展示；转让领养在卡片与详情页展示原主人联系方式，支持一键拨打与复制；救助登记、管理端档案可设置专题、领养方式与转让联系人。
- **移动端适配**：导航单行横向滑动、表格横向滚动、卡片单列、弹窗自适应；当前栏目在导航中有橙色描边高亮。
- **守护课堂（宠物急救 / 护理视频）**：顶部导航 `/videos`「守护课堂」，首页「守护驿站」下方同步提供搜索入口条与快捷症状标签（猫呕吐、狗狗感冒、误食中毒、外伤止血、中暑急救、守宫缺钙等）。后端 `GET /api/videos/search` 代理哔哩哔哩公开搜索接口（带 buvid cookie、10 分钟缓存，失败时回退为跳转 B 站搜索页），前端展示封面 / 标题 / UP 主 / 播放量 / 时长，点击新窗口打开原视频；页面附有「仅供参考、紧急情况尽快就医」的提示。
- **关注与私信（深度交流）**：在社区帖子作者旁或个人主页点「关注」「私信」即可建立联系。规则：**先关注对方才能主动发私信；单向关注时一次只能发 1 条，要等对方回复后才能发下一条（收到消息的一方无需回关即可直接回复）；双方互相关注（双向关注）后不限条数**。顶部导航「消息」带未读角标，`/messages` 提供会话列表与聊天窗口；个人主页可查看「关注者 / 正在关注」列表并回关。
- **个人主页**：`/users/:id` 公开，汇总该用户发布的社区动态与救助日记，顶部导航「我的主页」可进入自己的主页。
- **实名认证防重复**：注册时可选填真实姓名 + 身份证号；若该身份证已在平台完成实名，新账号自动同步实名状态，无需再认证一次；`/auth/verify` 也会识别已实名身份并直接同步。

### 核心业务闭环（状态机）

```
待救助 observed → 救助中 rescuing → 待领养 available → 已领养 adopted → 已结案 closed
```

- **审核通过**在一个数据库事务内完成：该申请置为 approved、动物置为 adopted、同一动物其他 pending 申请自动驳回、并生成一条 30 天后的回访记录。
- **重复申请**由部分唯一索引拦截：同一人对同一动物只允许一条「待审核 / 已通过」的申请。

## 目录结构

```
├── backend/                 # Express 后端
│   ├── server.js            # 入口：API + 托管构建后的前端（单端口）
│   └── src/
│       ├── db.js            # 初始化：建表 + 种子数据
│       ├── auth.js          # JWT 签发/校验、角色守卫
│       └── routes/          # auth / animals / rescue / applications / followups / users / social（关注与私信）/ stats ...
├── frontend/                # Vue3 前端
│   └── src/
│       ├── views/           # 登录/注册/首页/详情/我的申请/志愿者登记/管理端各页
│       ├── components/      # Layout / AnimalCard / StatusTag / Pagination / Timeline ...
│       ├── stores/          # Pinia（auth）
│       └── router/          # 路由 + 守卫
├── db/
│   ├── schema.sql           # 建表脚本（含 follows 关注表、messages 私信表 + 索引）
│   ├── supabase_follow_messages.sql  # 线上 Supabase 关注 / 私信迁移 SQL
│   └── seed.sql             # 演示数据
└── docs/                    # 需求与功能设计、接口清单与页面结构
```

## 本地运行

```bash
# 安装依赖（前后端）
npm run install:all          # 或分别：
#   npm --prefix backend install
#   npm --prefix frontend install

# 启动后端（默认 3000，首次启动自动建库并写入演示数据）
npm run dev:backend

# 另开终端，启动前端开发服务（默认 5173，/api 代理到 3000）
npm run dev:frontend
```

前端本地访问：`http://localhost:5173`

## 生产构建与部署

```bash
npm run install:all          # 安装依赖并构建前端到 frontend/dist
npm start                    # node backend/server.js，单端口同时提供 /api 与静态前端
```

- 部署为**单端口 HTTP 服务**：Express 监听 `PORT`（绑定 `0.0.0.0`），`/api/*` 走接口，其余请求回退到 `frontend/dist/index.html`。
- 环境变量见 `backend/.env.example`（`PORT`、`JWT_SECRET`）。数据库文件随应用保存在 `backend/dbdata/app.db`。

## 测试账号

| 角色 | 用户名 | 密码 |
|---|---|---|
| 管理员 | admin | Admin@123 |
| 志愿者 | volunteer | Volunteer@123 |
| 居民 | resident | Resident@123 |
| 认证机构 | center | Center@123 |

> 演示数据已包含覆盖各状态的动物、救助时间线、领养申请与一条已到期的回访，便于直接演示。

## 主要接口

共 21 个核心 REST 接口，另有社区、毛孩日记、爱心活动、个人主页等迭代接口；统一响应 `{ code, message, data }`，分页参数 `page` / `pageSize`。详见 `docs/接口清单与页面结构.md`。

## Supabase 线上部署

线上 API 由 Supabase Edge Function `api` 提供（单文件源码：`supabase/functions/api/index.ts`），图片存放于 Storage 公开桶 `files/uploads/`，接口与本地 Express 后端完全对齐。
部署步骤、自检命令与前端上线方式见 [`docs/Supabase部署说明.md`](docs/Supabase部署说明.md)。

- API 基地址：`https://xvniexajqbvmywtkqtqo.supabase.co/functions/v1/api`
- 前端单独部署时设置 `VITE_API_BASE_URL=https://xvniexajqbvmywtkqtqo.supabase.co/functions/v1`（示例见 `frontend/.env.production.example`）

### 一键部署（每次改动后执行）

工作区 `.workbuddy/deploy.py`（令牌存于 `.workbuddy/tokens.json`，不入库）一次完成三件事：

```bash
# 在仓库根目录执行：推 main（源码 + Edge 源码）→ 构建并推 gh-pages（前端）→ Supabase 迁移 + Edge 部署
npm run deploy -- -m "本次改动说明"
# 也可只跑其中一项：main / frontend / backend
python ../.workbuddy/deploy.py all -m "本次改动说明"
```

- `main`：提交本地改动并推送 GitHub（git push 失败自动改用 GitHub REST API 兜底）；
- `frontend`：`VITE_BASE_PATH=/xiangmu/` 构建到 `frontend/dist-gh`，生成 `404.html` 与 `.nojekyll`，推到 `gh-pages` 并等待 Pages 构建、核对线上入口资源；
- `backend`：读取 `.workbuddy/tokens.json` 的 `supabase_access_token`（`sbp_` 开头 Personal Access Token），按序执行 `db/supabase_*.sql` 幂等迁移，再用 Supabase CLI 部署 Edge Function `api` 并自检版本；未配置令牌时自动跳过并提示。
