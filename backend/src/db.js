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
  ['verified_at', 'TEXT']
]) {
  if (!userCols.includes(col)) raw.exec(`ALTER TABLE users ADD COLUMN ${col} ${def}`)
}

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

// 用真实 bcrypt 哈希替换 seed 中的占位符
const accounts = { admin: 'Admin@123', volunteer: 'Volunteer@123', resident: 'Resident@123' }
const upd = db.prepare('UPDATE users SET password_hash = ? WHERE username = ?')
for (const [u, p] of Object.entries(accounts)) {
  if (db.prepare('SELECT id FROM users WHERE username=?').get(u)) upd.run(bcrypt.hashSync(p, 10), u)
}

module.exports = db
