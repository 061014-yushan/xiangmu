# 社区流浪宠物救助与领养协同平台

面向社区「流浪猫狗发现 → 救助 → 建档 → 领养 → 回访」全流程的协同管理 Web 应用。
用一条可追溯的记录，替代散落在微信群 / 朋友圈里的无序信息。

## 技术栈

| 层 | 选型 |
|---|---|
| 前端 | Vue 3 + Vite + Vue Router + Pinia + Axios，响应式 |
| 后端 | Node.js + Express + JWT（jsonwebtoken）+ bcryptjs |
| 数据库 | SQLite（better-sqlite3），含主键、外键、联合索引与部分唯一索引 |

## 功能

- **居民 / 领养人（user）**：浏览与搜索流浪动物、查看详情、提交领养申请、查看我的申请、取消待审核申请。
- **志愿者（volunteer）**：居民全部权限 + 救助登记（可为新动物建档并写首条救助记录）、查看我的救助记录、处理分配给自己的回访。
- **管理员（admin）**：动物档案增删改查与状态流转、领养申请审核（通过 / 驳回）、回访管理、用户管理、统计看板。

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
│       └── routes/          # auth / animals / rescue / applications / followups / users / stats
├── frontend/                # Vue3 前端
│   └── src/
│       ├── views/           # 登录/注册/首页/详情/我的申请/志愿者登记/管理端各页
│       ├── components/      # Layout / AnimalCard / StatusTag / Pagination / Timeline ...
│       ├── stores/          # Pinia（auth）
│       └── router/          # 路由 + 守卫
├── db/
│   ├── schema.sql           # 建表脚本（6 表 + 索引）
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
- 环境变量见 `backend/.env.example`（`PORT`、`JWT_SECRET`）。数据库文件随应用保存在 `backend/data/`。

## 测试账号

| 角色 | 用户名 | 密码 |
|---|---|---|
| 管理员 | admin | Admin@123 |
| 志愿者 | volunteer | Volunteer@123 |
| 居民 | resident | Resident@123 |

> 演示数据已包含覆盖各状态的动物、救助时间线、领养申请与一条已到期的回访，便于直接演示。

## 主要接口

共 21 个 REST 接口，详见 `docs/接口清单与页面结构.md`。统一响应 `{ code, message, data }`，分页参数 `page` / `pageSize`。
