const router = require('express').Router()
const db = require('../db')
const { authRequired, verifiedRequired } = require('../auth')

// 毛孩日记：救助中心动态（center）+ 领养人分享（adopter）
const SELECT = `
  SELECT u.*, a.name AS animal_name, a.type AS animal_type, a.cover_image AS animal_cover,
         (SELECT name FROM users uu WHERE uu.id = u.author_id) AS author_name
    FROM updates u
    LEFT JOIN animals a ON a.id = u.animal_id
`

// 1. 列表（source=center|adopter 筛选，可按动物筛选）
router.get('/updates', (req, res) => {
  const { source, animal_id, page = 1, pageSize = 10 } = req.query
  const p = parseInt(page) || 1
  const ps = Math.min(parseInt(pageSize) || 10, 50)
  let where = '1=1', params = []
  if (source === 'center' || source === 'adopter') { where += ' AND u.source=?'; params.push(source) }
  if (animal_id) { where += ' AND u.animal_id=?'; params.push(parseInt(animal_id)) }
  const total = db.prepare(`SELECT COUNT(*) AS n FROM updates u WHERE ${where}`).get(...params).n
  const list = db.prepare(`${SELECT} WHERE ${where} ORDER BY u.created_at DESC, u.id DESC LIMIT ? OFFSET ?`)
    .all(...params, ps, (p - 1) * ps)
  res.json({ code: 0, message: 'ok', data: { list, total, page: p, pageSize: ps } })
})

// 2. 发布（需登录 + 已实名；救助中心动态仅志愿者/管理员，领养人分享任何已实名用户）
router.post('/updates', authRequired, verifiedRequired('分享毛孩近况涉及动物信息，请先完成实名认证'), (req, res) => {
  const { animal_id, title, content, image_path, source } = req.body || {}
  const t = String(title || '').trim()
  if (!t) return res.status(422).json({ code: 422, message: '标题不能为空' })
  if (t.length > 60) return res.status(422).json({ code: 422, message: '标题最多 60 字' })

  // 窗口归属：前端指定优先；未指定时按角色推断（志愿者/管理员→救助中心，其余→领养人）
  let src
  if (source === 'center' || source === 'adopter') src = source
  else src = ['volunteer', 'admin'].includes(req.user.role) ? 'center' : 'adopter'
  if (src === 'center' && !['volunteer', 'admin'].includes(req.user.role))
    return res.status(403).json({ code: 403, message: '救助中心动态仅救助中心 / 志愿者可发布' })

  if (animal_id) {
    const a = db.prepare('SELECT id FROM animals WHERE id=?').get(parseInt(animal_id))
    if (!a) return res.status(404).json({ code: 404, message: '关联的动物不存在' })
  }
  const info = db.prepare(
    'INSERT INTO updates(animal_id, author_id, source, title, content, image_path) VALUES(?,?,?,?,?,?)'
  ).run(animal_id ? parseInt(animal_id) : null, req.user.id, src, t, String(content || '').trim(), image_path || null)
  const item = db.prepare(`${SELECT} WHERE u.id = ?`).get(info.lastInsertRowid)
  res.json({ code: 0, message: '发布成功', data: item })
})

// 3. 点赞（再次调用取消）
router.post('/updates/:id/like', authRequired, (req, res) => {
  const u = db.prepare('SELECT id, likes FROM updates WHERE id=?').get(req.params.id)
  if (!u) return res.status(404).json({ code: 404, message: '动态不存在' })
  db.prepare('UPDATE updates SET likes = MAX(0, likes + 1) WHERE id=?').run(u.id)
  res.json({ code: 0, message: 'ok', data: { likes: u.likes + 1 } })
})

// 4. 删除自己的日记
router.delete('/updates/:id', authRequired, (req, res) => {
  const u = db.prepare('SELECT id, author_id FROM updates WHERE id=?').get(req.params.id)
  if (!u) return res.status(404).json({ code: 404, message: '动态不存在' })
  if (u.author_id !== req.user.id) return res.status(403).json({ code: 403, message: '只能删除自己的动态' })
  db.prepare('DELETE FROM updates WHERE id=?').run(u.id)
  res.json({ code: 0, message: '已删除' })
})

module.exports = router
