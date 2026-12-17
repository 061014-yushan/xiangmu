const router = require('express').Router()
const db = require('../db')
const { authRequired } = require('../auth')

// 多图封面：cover_images（逗号分隔）优先，否则回退到单张 cover_image
function withCovers(row) {
  const covers = row.cover_images
    ? row.cover_images.split(',').map((s) => s.trim()).filter(Boolean)
    : (row.cover_image ? [row.cover_image] : [])
  return { ...row, covers }
}

// 爱心活动列表：首页推文式卡片（摘要，不返回正文）
router.get('/activities', (req, res) => {
  const { status, category, kw, page = 1, pageSize = 10 } = req.query
  const p = Math.max(1, parseInt(page) || 1)
  const ps = Math.min(parseInt(pageSize) || 10, 50)
  const where = []
  const params = []
  if (status === 'ongoing' || status === 'ended') { where.push('status = ?'); params.push(status) }
  if (category) { where.push('category = ?'); params.push(category) }
  if (kw) { where.push('(title LIKE ? OR summary LIKE ?)'); params.push(`%${kw}%`, `%${kw}%`) }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const total = db.prepare(`SELECT COUNT(*) AS n FROM activities ${whereSql}`).get(...params).n
  const list = db.prepare(`SELECT id,title,summary,cover_image,cover_images,category,location,event_date,organizer,
      views,likes,status,author_id,created_at FROM activities ${whereSql}
      ORDER BY CASE status WHEN 'ongoing' THEN 0 ELSE 1 END, created_at DESC, id DESC
      LIMIT ? OFFSET ?`).all(...params, ps, (p - 1) * ps).map(withCovers)
  res.json({ code: 0, message: 'ok', data: { list, total, page: p, pageSize: ps } })
})

// 活动详情：阅读量 +1，返回正文
router.get('/activities/:id', (req, res) => {
  const item = db.prepare('SELECT * FROM activities WHERE id=?').get(req.params.id)
  if (!item) return res.status(404).json({ code: 404, message: '活动不存在' })
  db.prepare('UPDATE activities SET views = views + 1 WHERE id=?').run(item.id)
  item.views += 1
  const org = db.prepare('SELECT name FROM users WHERE id=?').get(item.author_id)
  item.organizer_name = org ? org.name : null
  res.json({ code: 0, message: 'ok', data: withCovers(item) })
})

// 点赞（再次调用继续 +1，与社区一致）
router.post('/activities/:id/like', authRequired, (req, res) => {
  const a = db.prepare('SELECT id, likes FROM activities WHERE id=?').get(req.params.id)
  if (!a) return res.status(404).json({ code: 404, message: '活动不存在' })
  db.prepare('UPDATE activities SET likes = likes + 1 WHERE id=?').run(a.id)
  res.json({ code: 0, message: 'ok', data: { likes: a.likes + 1 } })
})

module.exports = router
