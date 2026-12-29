const path = require('path')
const fs = require('fs')
const { DatabaseSync } = require('node:sqlite')
const bcrypt = require('bcryptjs')

const projectRoot = path.join(__dirname, '..', '..')
const dataDir = path.join(__dirname, '..', 'dbdata')
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true })

// 用户上传目录（拍照/图片）
const uploadsDir = path.join(__dirname, '..', 'uploads')
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true })

const dbPath = process.env.DATABASE_PATH || path.join(dataDir, 'app.db')
const raw = new DatabaseSync(dbPath)
raw.exec('PRAGMA journal_mode = WAL;')
raw.exec('PRAGMA foreign_keys = ON;')


// 事务辅助（与 better-sqlite3 的 db.transaction(fn)() 用法一致）
function transaction(fn) {
  return function runTransaction() {
    raw.exec('BEGIN')
    try {
      const result = fn()
      raw.exec('COMMIT')
      return result
    } catch (err) {
      raw.exec('ROLLBACK')
      throw err
    }
  }
}

// 对外暴露与 better-sqlite3 兼容的接口：prepare / exec / transaction
const db = {
  prepare: (sql) => raw.prepare(sql),
  exec: (sql) => raw.exec(sql),
  transaction,
  close: () => raw.close()
}

// 建表（幂等）
const schema = fs.readFileSync(path.join(projectRoot, 'db', 'schema.sql'), 'utf8')
db.exec(schema)

// 轻量迁移：老库补齐新增列（新库由 schema.sql 直接建好，幂等）
const userCols = raw.prepare("PRAGMA table_info(users)").all().map((c) => c.name)
for (const [col, def] of [
  ['real_name', 'TEXT'],
  ['id_card', 'TEXT'],
  ['verified', 'INTEGER NOT NULL DEFAULT 0'],
  ['verified_at', 'TEXT'],
  ['org_verified', 'INTEGER NOT NULL DEFAULT 0'],
  ['org_name', 'TEXT'],
  ['avatar', 'TEXT'],
  ['bio', 'TEXT'],
  ['followers_public', 'INTEGER NOT NULL DEFAULT 1']
]) {
  if (!userCols.includes(col)) raw.exec(`ALTER TABLE users ADD COLUMN ${col} ${def}`)
}

// 老库补齐毛孩日记的「机构动态」字段
const updCols = raw.prepare('PRAGMA table_info(updates)').all().map((c) => c.name)
for (const [col, def] of [
  ['pet_name', 'TEXT'],
  ['condition_note', 'TEXT'],
  ['rescue_status', 'TEXT'],
  ['health_info', 'TEXT'],
  ['topic', "TEXT NOT NULL DEFAULT 'stray'"]
]) {
  if (!updCols.includes(col)) raw.exec(`ALTER TABLE updates ADD COLUMN ${col} ${def}`)
}

// 老库补齐：救助专题（流浪宠物 / 家养宠物 / 家养异宠）、领养方式（流浪领养 / 转让领养）、转让联系人
const animalCols = raw.prepare('PRAGMA table_info(animals)').all().map((c) => c.name)
for (const [col, def] of [
  ['topic', "TEXT NOT NULL DEFAULT 'stray'"],
  ['adoption_type', "TEXT NOT NULL DEFAULT 'stray'"],
  ['transfer_contact', 'TEXT'],
  ['latitude', 'REAL'],
  ['longitude', 'REAL']
]) {
  if (!animalCols.includes(col)) raw.exec(`ALTER TABLE animals ADD COLUMN ${col} ${def}`)
}
raw.exec('CREATE INDEX IF NOT EXISTS idx_animals_topic ON animals(topic, adoption_type)')
raw.exec('CREATE INDEX IF NOT EXISTS idx_updates_topic ON updates(topic, created_at DESC)')

// 老库补齐：救助登记现场图、评论点赞
const rescueCols = raw.prepare('PRAGMA table_info(rescue_records)').all().map((c) => c.name)
if (!rescueCols.includes('image_path')) raw.exec('ALTER TABLE rescue_records ADD COLUMN image_path TEXT')
const commentCols = raw.prepare('PRAGMA table_info(post_comments)').all().map((c) => c.name)
if (!commentCols.includes('likes')) raw.exec('ALTER TABLE post_comments ADD COLUMN likes INTEGER NOT NULL DEFAULT 0')

// 首次启动写入演示数据
const count = db.prepare('SELECT COUNT(*) AS n FROM users').get().n
if (count === 0) {
  const seed = fs.readFileSync(path.join(projectRoot, 'db', 'seed.sql'), 'utf8')
  db.exec(seed)
}

// 毛孩日记演示数据（老库独立补种：表为空时写入）
const updCount = db.prepare('SELECT COUNT(*) AS n FROM updates').get().n
if (updCount === 0) {
  db.exec(fs.readFileSync(path.join(projectRoot, 'db', 'seed_updates.sql'), 'utf8'))
}

// 爱心活动演示数据（首页推文式链接；老库独立补种：表为空时写入）
const actCount = db.prepare('SELECT COUNT(*) AS n FROM activities').get().n
if (actCount === 0) {
  db.exec(fs.readFileSync(path.join(projectRoot, 'db', 'seed_activities.sql'), 'utf8'))
}

// 轻量迁移：老库 activities 表补齐多图轮播列
const actCols = raw.prepare('PRAGMA table_info(activities)').all().map((c) => c.name)
if (!actCols.includes('cover_images')) raw.exec('ALTER TABLE activities ADD COLUMN cover_images TEXT')

// 同步活动封面为实拍图（幂等，仅首次初始化）
db.exec(fs.readFileSync(path.join(projectRoot, 'db', 'seed_activity_covers.sql'), 'utf8'))

// 机构认证演示数据 + 救助中心动态演示数据（均幂等，可重复启动）
db.exec(fs.readFileSync(path.join(projectRoot, 'db', 'seed_org_demo.sql'), 'utf8'))
db.exec(fs.readFileSync(path.join(projectRoot, 'db', 'seed_center_updates.sql'), 'utf8'))
db.exec(fs.readFileSync(path.join(projectRoot, 'db', 'seed_comment_heat.sql'), 'utf8'))
// 救助专题演示数据：家养宠物 / 家养异宠 / 转让领养（幂等，可重复启动）
db.exec(fs.readFileSync(path.join(projectRoot, 'db', 'seed_topics.sql'), 'utf8'))
// 演示档案定位坐标（幂等，仅补齐尚无坐标的记录）
db.exec(fs.readFileSync(path.join(projectRoot, 'db', 'seed_locations.sql'), 'utf8'))

// 用真实 bcrypt 哈希替换 seed 中的占位符
const accounts = { admin: 'Admin@123', volunteer: 'Volunteer@123', resident: 'Resident@123', center: 'Center@123' }
const upd = db.prepare('UPDATE users SET password_hash = ? WHERE username = ?')
for (const [u, p] of Object.entries(accounts)) {
  if (db.prepare('SELECT id FROM users WHERE username=?').get(u)) upd.run(bcrypt.hashSync(p, 10), u)
}

module.exports = db
