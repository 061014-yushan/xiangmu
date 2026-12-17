const router = require('express').Router()
const db = require('../db')
const { authRequired, roleRequired } = require('../auth')

// 用户列表（管理员）
router.get('/', authRequired, roleRequired('admin'), (req, res) => {
  const { keyword, role, page = 1, pageSize = 10 } = req.query
  const p = parseInt(page) || 1, ps = Math.min(parseInt(pageSize) || 10, 50)
  let where = '1=1', params = []
  if (role) { where += ' AND role=?'; params.push(role) }
  if (keyword) { where += ' AND (username LIKE ? OR name LIKE ?)'; const k = '%' + keyword + '%'; params.push(k, k) }
  const total = db.prepare(`SELECT COUNT(*) n FROM users WHERE ${where}`).get(...params).n
  const list = db.prepare(`SELECT id,username,name,role,phone,disabled,created_at FROM users WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...params, ps, (p - 1) * ps)
  res.json({ code: 0, message: 'ok', data: { list, total, page: p, pageSize: ps } })
})

// 改角色 / 启用禁用（管理员，不能禁用自己）
router.patch('/:id', authRequired, roleRequired('admin'), (req, res) => {
  const id = parseInt(req.params.id)
  const b = req.body || {}
  if (id === req.user.id && b.disabled) return res.status(422).json({ code: 422, message: '不能禁用自己' })
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(id)
  if (!u) return res.status(404).json({ code: 404, message: '用户不存在' })
  const role = b.role ?? null
  const disabled = b.disabled != null ? (b.disabled ? 1 : 0) : null
  db.prepare('UPDATE users SET role=COALESCE(?,role),disabled=COALESCE(?,disabled) WHERE id=?').run(role, disabled, id)
  res.json({ code: 0, message: 'ok' })
})

module.exports = router
