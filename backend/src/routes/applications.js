const router = require('express').Router()
const db = require('../db')
const { authRequired, roleRequired } = require('../auth')
const { now, addDays } = require('../util')

// 提交领养申请（居民 / 志愿者 / 管理员）
router.post('/animals/:id/applications', authRequired, (req, res) => {
  const id = parseInt(req.params.id)
  const a = db.prepare('SELECT * FROM animals WHERE id=?').get(id)
  if (!a) return res.status(404).json({ code: 404, message: '动物不存在' })
  if (a.status !== 'available') return res.status(409).json({ code: 409, message: '该动物当前不可申请领养' })
  const inflight = db.prepare("SELECT id FROM adoption_applications WHERE animal_id=? AND applicant_id=? AND status IN('pending','approved')").get(id, req.user.id)
  if (inflight) return res.status(409).json({ code: 409, message: '你已提交过申请，请勿重复提交' })
  const { reason, contact } = req.body || {}
  if (!reason) return res.status(422).json({ code: 422, message: '请填写申请理由' })
  const info = db.prepare('INSERT INTO adoption_applications(animal_id,applicant_id,reason,contact) VALUES(?,?,?,?)')
    .run(id, req.user.id, reason, contact || null)
  res.json({ code: 0, message: 'ok', data: db.prepare('SELECT * FROM adoption_applications WHERE id=?').get(info.lastInsertRowid) })
})

// 我的申请
router.get('/applications/mine', authRequired, (req, res) => {
  const { status, page = 1, pageSize = 10 } = req.query
  const p = parseInt(page) || 1, ps = Math.min(parseInt(pageSize) || 10, 50)
  let where = 'ap.applicant_id=?', params = [req.user.id]
  if (status) { where += ' AND ap.status=?'; params.push(status) }
  const total = db.prepare(`SELECT COUNT(*) n FROM adoption_applications ap WHERE ${where}`).get(...params).n
  const list = db.prepare(`SELECT ap.*,a.name animal_name,a.type,a.cover_image FROM adoption_applications ap JOIN animals a ON a.id=ap.animal_id
      WHERE ${where} ORDER BY ap.created_at DESC LIMIT ? OFFSET ?`).all(...params, ps, (p - 1) * ps)
  res.json({ code: 0, message: 'ok', data: { list, total, page: p, pageSize: ps } })
})

// 审核列表（管理员）
router.get('/applications', authRequired, roleRequired('admin'), (req, res) => {
  const { status, keyword, page = 1, pageSize = 10 } = req.query
  const p = parseInt(page) || 1, ps = Math.min(parseInt(pageSize) || 10, 50)
  let where = '1=1', params = []
  if (status) { where += ' AND ap.status=?'; params.push(status) }
  if (keyword) { where += ' AND (a.name LIKE ? OR u.name LIKE ?)'; const k = '%' + keyword + '%'; params.push(k, k) }
  const total = db.prepare(`SELECT COUNT(*) n FROM adoption_applications ap JOIN animals a ON a.id=ap.animal_id JOIN users u ON u.id=ap.applicant_id WHERE ${where}`).get(...params).n
  const list = db.prepare(`SELECT ap.*,a.name animal_name,a.type,a.cover_image,u.name applicant_name,u.phone applicant_phone
      FROM adoption_applications ap JOIN animals a ON a.id=ap.animal_id JOIN users u ON u.id=ap.applicant_id
      WHERE ${where} ORDER BY ap.created_at DESC LIMIT ? OFFSET ?`).all(...params, ps, (p - 1) * ps)
  res.json({ code: 0, message: 'ok', data: { list, total, page: p, pageSize: ps } })
})

// 审核通过 / 驳回（管理员，事务）
router.patch('/applications/:id/review', authRequired, roleRequired('admin'), (req, res) => {
  const id = parseInt(req.params.id)
  const ap = db.prepare('SELECT * FROM adoption_applications WHERE id=?').get(id)
  if (!ap) return res.status(404).json({ code: 404, message: '申请不存在' })
  if (ap.status !== 'pending') return res.status(409).json({ code: 409, message: '该申请已被处理' })
  const { action, reject_reason } = req.body || {}
  const doWork = () => {
    const ts = now()
    if (action === 'approve') {
      db.prepare("UPDATE adoption_applications SET status='rejected',reject_reason='该动物已被领养',reviewer_id=?,reviewed_at=? WHERE animal_id=? AND id<>? AND status='pending'").run(req.user.id, ts, ap.animal_id, id)
      db.prepare("UPDATE adoption_applications SET status='approved',reviewer_id=?,reviewed_at=? WHERE id=?").run(req.user.id, ts, id)
      db.prepare("UPDATE animals SET status='adopted' WHERE id=?").run(ap.animal_id)
      db.prepare('INSERT INTO followups(animal_id,application_id,due_date) VALUES(?,?,?)').run(ap.animal_id, id, addDays(30))
    } else if (action === 'reject') {
      db.prepare("UPDATE adoption_applications SET status='rejected',reject_reason=?,reviewer_id=?,reviewed_at=? WHERE id=?").run(reject_reason || '不符合领养条件', req.user.id, ts, id)
    } else {
      throw new Error('BAD_ACTION')
    }
  }
  try {
    db.transaction(doWork)()
    res.json({ code: 0, message: 'ok' })
  } catch (e) {
    if (e.message === 'BAD_ACTION') return res.status(422).json({ code: 422, message: '操作类型错误' })
    res.status(500).json({ code: 500, message: '处理失败' })
  }
})

// 取消申请（本人，仅待审核）
router.patch('/applications/:id/cancel', authRequired, (req, res) => {
  const id = parseInt(req.params.id)
  const ap = db.prepare('SELECT * FROM adoption_applications WHERE id=?').get(id)
  if (!ap) return res.status(404).json({ code: 404, message: '申请不存在' })
  if (ap.applicant_id !== req.user.id) return res.status(403).json({ code: 403, message: '只能取消自己的申请' })
  if (ap.status !== 'pending') return res.status(409).json({ code: 409, message: '只能取消待审核的申请' })
  db.prepare("UPDATE adoption_applications SET status='cancelled' WHERE id=?").run(id)
  res.json({ code: 0, message: 'ok' })
})

module.exports = router
