const router = require('express').Router()
const db = require('../db')
const { authRequired, roleRequired } = require('../auth')
const { addDays } = require('../util')

// 待回访 / 已回访列表
router.get('/', authRequired, roleRequired('volunteer', 'admin'), (req, res) => {
  const { due, page = 1, pageSize = 10 } = req.query
  const p = parseInt(page) || 1, ps = Math.min(parseInt(pageSize) || 10, 50)
  let where = '1=1', params = []
  if (req.user.role === 'volunteer') { where += ' AND (f.followup_by IS NULL OR f.followup_by = ?)'; params.push(req.user.id) }
  if (due) { where += " AND f.done_date IS NULL AND f.due_date <= date('now','localtime')" }
  const total = db.prepare(`SELECT COUNT(*) n FROM followups f WHERE ${where}`).get(...params).n
  const list = db.prepare(`SELECT f.*,a.name animal_name,a.id aid,a.type,u.name adopter
      FROM followups f JOIN animals a ON a.id=f.animal_id
      LEFT JOIN adoption_applications ap ON ap.id=f.application_id
      LEFT JOIN users u ON u.id=ap.applicant_id
      WHERE ${where} ORDER BY f.due_date ASC LIMIT ? OFFSET ?`).all(...params, ps, (p - 1) * ps)
  res.json({ code: 0, message: 'ok', data: { list, total, page: p, pageSize: ps } })
})

// 登记回访结果
router.patch('/:id', authRequired, roleRequired('volunteer', 'admin'), (req, res) => {
  const id = parseInt(req.params.id)
  const f = db.prepare('SELECT * FROM followups WHERE id=?').get(id)
  if (!f) return res.status(404).json({ code: 404, message: '回访不存在' })
  if (req.user.role === 'volunteer' && f.followup_by != null && f.followup_by !== req.user.id)
    return res.status(403).json({ code: 403, message: '无权限处理该回访' })
  const { result, note } = req.body || {}
  if (!result) return res.status(422).json({ code: 422, message: '回访结果必填' })
  db.prepare("UPDATE followups SET result=?,note=?,done_date=datetime('now','localtime'),followup_by=COALESCE(?,followup_by) WHERE id=?")
    .run(result, note || null, req.user.id, id)
  if (result === 'follow') {
    db.prepare('INSERT INTO followups(animal_id,application_id,followup_by,due_date) VALUES(?,?,?,?)')
      .run(f.animal_id, f.application_id, req.user.id, addDays(14))
  }
  res.json({ code: 0, message: 'ok' })
})

module.exports = router
