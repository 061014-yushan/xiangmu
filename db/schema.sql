-- ============================================================
-- 社区流浪宠物救助与领养协同平台  ——  建表脚本（SQLite 版）
-- 若用 MySQL/PostgreSQL，见文件末尾"迁移差异说明"
-- ============================================================
PRAGMA foreign_keys = ON;

-- 1. 用户表 ---------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT    NOT NULL UNIQUE,                    -- 登录名，唯一索引（UNIQUE 自带）
  password_hash TEXT    NOT NULL,                           -- bcrypt 哈希，绝不存明文
  name          TEXT    NOT NULL,                           -- 显示名称
  role          TEXT    NOT NULL DEFAULT 'user'
                CHECK (role IN ('user','volunteer','admin')),
  phone         TEXT,                                       -- 联系方式（仅本人与管理员可见）
  real_name     TEXT,                                       -- 实名认证：真实姓名
  id_card       TEXT,                                       -- 实名认证：身份证号
  verified      INTEGER NOT NULL DEFAULT 0
                CHECK (verified IN (0,1)),                  -- 是否已通过实名认证
  verified_at   TEXT,                                       -- 实名认证通过时间
  org_verified  INTEGER NOT NULL DEFAULT 0
                CHECK (org_verified IN (0,1)),               -- 是否已通过「企业 / 机构认证」
  org_name      TEXT,                                       -- 审核通过的机构名称（公开展示）
  avatar        TEXT,                                       -- 主页头像（/uploads/xxx）
  bio           TEXT,                                       -- 个性签名
  cover         TEXT,                                       -- 个人主页背景图（/uploads/xxx，空则用系统默认背景）
  pet_no        TEXT UNIQUE,                                -- 毛孩号：注册年份(4位)+全局注册序号(10位补0)，如 20260000000001
  followers_public INTEGER NOT NULL DEFAULT 1
                CHECK (followers_public IN (0,1)),          -- 关注者是否对外开放（1 公开 / 0 仅自己可见）
  disabled      INTEGER NOT NULL DEFAULT 0
                CHECK (disabled IN (0,1)),                  -- 软禁用
  created_at    TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- 2. 动物档案表 -----------------------------------------------
CREATE TABLE IF NOT EXISTS animals (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT    NOT NULL,                         -- 昵称（可后补，如"橘猫-001"）
  type            TEXT    NOT NULL CHECK (btrim(type) <> ''), -- 内置 cat / dog / other（其他时直接存具体类型，如 兔子、鹦鹉）
  status          TEXT    NOT NULL DEFAULT 'observed'
                  CHECK (status IN ('observed','rescuing','available','adopted','closed')),
  -- 状态机：observed 待救助 -> rescuing 救助中 -> available 待领养
  --         -> adopted 已领养 -> closed 已结案
  found_location  TEXT,                                     -- 发现地点
  latitude        REAL,                                     -- 定位纬度（GCJ-02，腾讯地图坐标系）
  longitude       REAL,                                     -- 定位经度（GCJ-02，腾讯地图坐标系）
  found_at        TEXT,                                     -- 发现时间
  description     TEXT,                                     -- 描述：毛色、性格
  health_note     TEXT,                                     -- 健康情况说明
  vaccinated      INTEGER NOT NULL DEFAULT 0 CHECK (vaccinated IN (0,1)),
  neutered        INTEGER NOT NULL DEFAULT 0 CHECK (neutered IN (0,1)),
  cover_image     TEXT,                                     -- 封面图 URL
  created_by      INTEGER REFERENCES users(id),
  created_at      TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
  -- 救助专题：stray 流浪宠物 / home 家养宠物 / exotic 家养异宠 / other 其他（自动识别不出时）
  topic           TEXT    NOT NULL DEFAULT 'stray' CHECK (topic IN ('stray','home','exotic','other')),
  -- 领养方式：stray 流浪领养 / transfer 转让领养（主人无力抚养，转给他人）
  adoption_type   TEXT    NOT NULL DEFAULT 'stray' CHECK (adoption_type IN ('stray','transfer')),
  transfer_contact TEXT,                                    -- 转让领养联系人 / 电话（便于联系）
  views           INTEGER NOT NULL DEFAULT 0               -- 浏览量（用于「全部」专题卡片热门封面排序）
);
CREATE INDEX IF NOT EXISTS idx_animals_status_type ON animals(status, type);
CREATE INDEX IF NOT EXISTS idx_animals_location    ON animals(found_location);
-- 注：idx_animals_topic 在 db.js 补齐 topic / adoption_type 列之后再创建（兼容老库升级）

-- 3. 救助记录表（一动物多条 = 救助时间线） ---------------------
CREATE TABLE IF NOT EXISTS rescue_records (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  animal_id   INTEGER NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
  rescuer_id  INTEGER NOT NULL REFERENCES users(id),
  action      TEXT    NOT NULL,                             -- 如"发现""接回""送医""绝育""疫苗"
  description TEXT,
  image_path  TEXT,                                         -- 现场照片 /uploads/xxx（普通用户只记录所见，不下病因结论）
  created_at  TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_rescue_animal_time ON rescue_records(animal_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rescue_rescuer     ON rescue_records(rescuer_id);

-- 4. 领养申请表 -----------------------------------------------
CREATE TABLE IF NOT EXISTS adoption_applications (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  animal_id     INTEGER NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
  applicant_id  INTEGER NOT NULL REFERENCES users(id),
  reason        TEXT    NOT NULL,                           -- 申请理由：养宠经验、居住环境
  contact       TEXT,                                       -- 联系方式
  status        TEXT    NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending','approved','rejected','cancelled')),
  reject_reason TEXT,
  reviewer_id   INTEGER REFERENCES users(id),
  reviewed_at   TEXT,
  adopted_at    TEXT,                                       -- 完成交接日期
  created_at    TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_app_animal_status ON adoption_applications(animal_id, status);
CREATE INDEX IF NOT EXISTS idx_app_applicant     ON adoption_applications(applicant_id, status);
-- 业务唯一性：同一人对同一动物只允许一条"在途"申请（pending / approved）
-- SQLite 部分唯一索引：仅约束未驳回/未取消的记录
CREATE UNIQUE INDEX IF NOT EXISTS uq_app_pending_per_user_animal
  ON adoption_applications(animal_id, applicant_id)
  WHERE status IN ('pending','approved');

-- 5. 回访表 ---------------------------------------------------
CREATE TABLE IF NOT EXISTS followups (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  animal_id      INTEGER NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
  application_id INTEGER REFERENCES adoption_applications(id) ON DELETE SET NULL,
  followup_by    INTEGER REFERENCES users(id),
  due_date       TEXT    NOT NULL,                          -- 应回访日期
  done_date      TEXT,                                      -- 实际回访日期（NULL = 未回访）
  result         TEXT    CHECK (result IS NULL OR result IN ('normal','follow','lost')),
  note           TEXT,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_followup_due  ON followups(due_date, done_date);
CREATE INDEX IF NOT EXISTS idx_followup_user ON followups(followup_by);

-- 6. 社区动态表 ------------------------------------------------
CREATE TABLE IF NOT EXISTS posts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  author_id   INTEGER NOT NULL REFERENCES users(id),
  title       TEXT    NOT NULL,                             -- 动态标题
  content     TEXT    NOT NULL DEFAULT '',                  -- 正文
  image_path  TEXT,                                         -- 配图（/uploads/xxx，NULL=无图）
  tags        TEXT    NOT NULL DEFAULT '',                  -- 标签，逗号分隔，如 小猫,小区
  category    TEXT    NOT NULL DEFAULT '其他',               -- 系统分类：猫咪/狗狗/兔子/鸟类/爬宠/其他
  category_src TEXT   NOT NULL DEFAULT 'tags'
                CHECK (category_src IN ('tags','ai','none')), -- 分类来源：标签 / 图片AI识别 / 未识别
  likes       INTEGER NOT NULL DEFAULT 0,                   -- 点赞数（冗余计数）
  created_at  TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_posts_category_time ON posts(category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_author        ON posts(author_id);

-- 7. 社区评论表 ------------------------------------------------
CREATE TABLE IF NOT EXISTS post_comments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id  INTEGER NOT NULL REFERENCES users(id),
  content    TEXT    NOT NULL,
  likes      INTEGER NOT NULL DEFAULT 0,                   -- 评论点赞数（冗余计数）
  created_at TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_comments_post ON post_comments(post_id, created_at DESC);

-- 评论点赞明细（一人一赞，可取消；避免无限刷赞）
CREATE TABLE IF NOT EXISTS comment_likes (
  comment_id INTEGER NOT NULL REFERENCES post_comments(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
  PRIMARY KEY (comment_id, user_id)
);

-- 评论「不感兴趣」明细（一人一次，可取消；不感兴趣的评论在本人视角下折叠显示）
CREATE TABLE IF NOT EXISTS comment_dislikes (
  comment_id INTEGER NOT NULL REFERENCES post_comments(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
  PRIMARY KEY (comment_id, user_id)
);

-- 帖子收藏 / 点赞明细 / 浏览记录（一人一条，可取消收藏或点赞；浏览保留最近一次）
CREATE TABLE IF NOT EXISTS post_favorites (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
  PRIMARY KEY (user_id, post_id)
);
CREATE TABLE IF NOT EXISTS post_likes (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
  PRIMARY KEY (user_id, post_id)
);
CREATE TABLE IF NOT EXISTS post_views (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  viewed_at  TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
  PRIMARY KEY (user_id, post_id)
);

-- 8. 毛孩日记表（救助中心动态 + 领养人分享） -----------------
CREATE TABLE IF NOT EXISTS updates (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  animal_id   INTEGER REFERENCES animals(id) ON DELETE SET NULL,   -- 关联毛孩（可空）
  author_id   INTEGER NOT NULL REFERENCES users(id),
  source      TEXT    NOT NULL
              CHECK (source IN ('center','adopter')),               -- center 救助中心 / adopter 领养人
  title       TEXT    NOT NULL,                                     -- 更新标题
  content     TEXT    NOT NULL DEFAULT '',                          -- 正文
  image_path  TEXT,                                                 -- 宠物近照 / 配图
  pet_name    TEXT,                                                 -- 宠物称呼（机构动态用）
  condition_note TEXT,                                              -- 病况概述，如「腹部猫藓伴脱毛」
  rescue_status  TEXT,                                              -- 救助进展：隔离观察 / 治疗中 / 康复中 / 待领养
  health_info TEXT,                                                 -- 机构体检项 JSON：疫苗 / 感冒 / 整体健康 / 异常项
  topic       TEXT    NOT NULL DEFAULT 'stray'
              CHECK (topic IN ('stray','home','exotic','other')),  -- 救助专题（与 animals.topic 对应）
  likes       INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_updates_source_time ON updates(source, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_updates_animal      ON updates(animal_id);
-- 注：idx_updates_topic 在 db.js 补齐 topic 列之后再创建（兼容老库升级）

-- 10. 企业 / 救助机构认证表（个人中心申请 → 管理员审核） -------
CREATE TABLE IF NOT EXISTS org_certifications (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  org_name     TEXT    NOT NULL,                             -- 机构名称
  license_no   TEXT,                                        -- 统一社会信用代码 / 登记证号
  contact_name TEXT,                                        -- 机构联系人
  contact_phone TEXT,                                       -- 机构联系电话（手机号注册，机构另留联系电话）
  address      TEXT,                                        -- 机构地址
  description  TEXT,                                        -- 资质 / 业务范围说明
  status       TEXT    NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending','approved','rejected')),
  review_note  TEXT,                                        -- 审核意见（驳回原因）
  reviewer_id  INTEGER REFERENCES users(id),
  reviewed_at  TEXT,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_org_cert_status ON org_certifications(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_org_cert_user   ON org_certifications(user_id);

-- 9. 爱心活动表（首页推文式链接 + 详情页） -------------------
CREATE TABLE IF NOT EXISTS activities (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT    NOT NULL,                             -- 活动标题
  summary     TEXT    NOT NULL DEFAULT '',                  -- 卡片摘要（推文式）
  content     TEXT    NOT NULL DEFAULT '',                  -- 详情页正文（段落用 \n 分隔）
  cover_image TEXT,                                        -- 封面图 /uploads/xxx
  cover_images TEXT,                                       -- 多图轮播封面，逗号分隔（第一张与 cover_image 相同）
  category    TEXT    NOT NULL DEFAULT '爱心活动',          -- 活动分类标签
  location    TEXT,                                        -- 活动地点
  event_date  TEXT,                                        -- 活动时间描述
  organizer   TEXT,                                        -- 主办方
  source_url  TEXT,                                        -- 原文推文链接（可选）
  views       INTEGER NOT NULL DEFAULT 0,
  likes       INTEGER NOT NULL DEFAULT 0,
  status      TEXT    NOT NULL DEFAULT 'ongoing'
              CHECK (status IN ('ongoing','ended')),
  author_id   INTEGER REFERENCES users(id),
  created_at  TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_activities_status_time ON activities(status, created_at DESC);

-- 11. 关注表（粉丝关系） -------------------------------------
-- 关注某人后可以给 TA 发私信；对方回关（互相关注）前只能发 1 条
CREATE TABLE IF NOT EXISTS follows (
  follower_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,  -- 关注者
  following_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,  -- 被关注者
  created_at   TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)                                   -- 不能关注自己
);
CREATE INDEX IF NOT EXISTS idx_follows_following ON follows(following_id);

-- 12. 私信表（深度交流） --------------------------------------
CREATE TABLE IF NOT EXISTS messages (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content     TEXT    NOT NULL CHECK (length(content) BETWEEN 1 AND 500),
  is_read     INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0,1)),
  created_at  TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
  CHECK (sender_id <> receiver_id)                                      -- 不能给自己发私信
);
CREATE INDEX IF NOT EXISTS idx_messages_pair ON messages(sender_id, receiver_id, id);
CREATE INDEX IF NOT EXISTS idx_messages_receiver_unread ON messages(receiver_id, is_read);

-- ============================================================
-- 迁移差异说明（若改用 MySQL / PostgreSQL）
-- 1) 自增主键：MySQL 用 `INT AUTO_INCREMENT`，PG 用 `SERIAL`/`GENERATED ALWAYS AS IDENTITY`
-- 2) 字符串：统一用 `VARCHAR(n)` / `TEXT`
-- 3) 默认时间：SQLite `datetime('now','localtime')` → MySQL `CURRENT_TIMESTAMP`，PG `now()`
-- 4) 部分唯一索引：
--    MySQL 8 不支持 WHERE 子句的部分索引 → 改为应用层校验 + 普通联合索引
--    PostgreSQL 写法与 SQLite 相同（CREATE UNIQUE INDEX ... WHERE ...）
-- 5) 布尔：脚本用 0/1 整数，跨三种库都可读
-- ============================================================
