const router = require('express').Router()
const db = require('../db')
const { authRequired, roleRequired, verifiedRequired } = require('../auth')

// 企业 / 救助机构认证：个人中心提交申请 → 管理员审核 → 通过后获得「救助中心动态」发布权限
const CERT_SELECT = `
  SELECT c.*, u.username, u.name AS user_name, u.phone AS user_phone,
         (SELECT name FROM users r WHERE r.id = c.reviewer_id) AS reviewer_name
    FROM org_certifications c JOIN users u ON u.id = c.user_id
`

// 1. 我的认证状态（登录）：前端据此展示「申请 / 审核中 / 已通过 / 被驳回」
router.get('/my', authRequired, (req, res) => {
  const u = db.prepare('SELECT org_verified, org_name, phone, verified FROM users WHERE id=?').get(req.user.id)
  const cert = db.prepare('SELECT * FROM org_certifications WHERE user_id=? ORDER BY id DESC LIMIT 1').get(req.user.id)
  res.json({ code: 0, message: 'ok', data: {
    cert: cert || null,
    org_verified: !!u?.org_verified,
    org_name: u?.org_name || null,
    verified: !!u?.verified,
    phone: u?.phone || null
  } })
})

// 2. 提交 / 重新提交认证申请（需实名，避免匿名机构发布宠物健康信息）
router.post('/apply', authRequired,
  verifiedRequired('申请机构认证需先完成实名认证'), (req, res) => {
    const b = req.body || {}
    const orgName = String(b.orgName || '').trim()
    const licenseNo = String(b.licenseNo || '').trim()
    const contactName = String(b.contactName || '').trim()
    const contactPhone = String(b.contactPhone || '').trim()
    const address = String(b.address || '').trim()
    const description = String(b.description || '').trim()
    if (orgName.length < 2 || orgName.length > 60) return res.status(422).json({ code: 422, message: '机构名称需 2–60 字' })
    if (licenseNo.length > 40) return res.status(422).json({ code: 422, message: '统一社会信用代码过长' })
    if (contactPhone && !/^[\d\-()\s]{7,20}$/.test(contactPhone))
      return res.status(422).json({ code: 422, message: '联系电话格式不正确' })
    if (description.length > 500) return res.status(422).json({ code: 422, message: '资质说明最多 500 字' })
    if (!description) return res.status(422).json({ code: 422, message: '请填写机构资质 / 业务范围说明' })

    const old = db.prepare('SELECT * FROM org_certifications WHERE user_id=? ORDER BY id DESC LIMIT 1').get(req.user.id)
    if (old?.status === 'approved') return res.status(409).json({ code: 409, message: '你已通过机构认证，无需重复申请' })
    if (old?.status === 'pending') return res.status(409).json({ code: 409, message: '认证申请审核中，请耐心等待' })

    const now = "datetime('now','localtime')"
    if (old) {
      // 被驳回后重新提交：沿用原记录，清空审核结果
      db.prepare(`UPDATE org_certifications SET org_name=?, license_no=?, contact_name=?, contact_phone=?,
                    address=?, description=?, status='pending', review_note=NULL, reviewer_id=NULL,
                    reviewed_at=NULL, created_at=${now} WHERE id=?`)
        .run(orgName, licenseNo || null, contactName || null, contactPhone || null,
             address || null, description, old.id)
      return res.json({ code: 0, message: '已重新提交认证申请', data: { id: old.id, status: 'pending' } })
    }
    const info = db.prepare(`INSERT INTO org_certifications
        (user_id, org_name, license_no, contact_name, contact_phone, address, description, status, created_at)
        VALUES(?,?,?,?,?,?,?,'pending',${now})`)
      .run(req.user.id, orgName, licenseNo || null, contactName || null, contactPhone || null,
           address || null, description)
    res.json({ code: 0, message: '认证申请已提交，等待管理员审核', data: { id: info.lastInsertRowid, status: 'pending' } })
  })

// 3. 认证申请列表（管理员）
router.get('/', authRequired, roleRequired('admin'), (req, res) => {
  const { status, page = 1, pageSize = 10 } = req.query
  const p = parseInt(page) || 1, ps = Math.min(parseInt(pageSize) || 10, 50)
  let where = '1=1', params = []
  if (['pending', 'approved', 'rejected'].includes(status)) { where += ' AND c.status=?'; params.push(status) }
  const total = db.prepare(`SELECT COUNT(*) AS n FROM org_certifications c WHERE ${where}`).get(...params).n
  const list = db.prepare(`${CERT_SELECT} WHERE ${where} ORDER BY
      CASE c.status WHEN 'pending' THEN 0 ELSE 1 END, c.created_at DESC, c.id DESC LIMIT ? OFFSET ?`)
    .all(...params, ps, (p - 1) * ps)
  res.json({ code: 0, message: 'ok', data: { list, total, page: p, pageSize: ps } })
})

// 4. 审核（管理员）：通过则同步 users.org_verified / org_name，即时获得发布权限
router.patch('/:id/review', authRequired, roleRequired('admin'), (req, res) => {
  const id = parseInt(req.params.id)
  const { action, note } = req.body || {}
  if (!['approve', 'reject'].includes(action)) return res.status(422).json({ code: 422, message: '审核操作不正确' })
  const c = db.prepare('SELECT * FROM org_certifications WHERE id=?').get(id)
  if (!c) return res.status(404).json({ code: 404, message: '认证申请不存在' })
  if (c.status !== 'pending') return res.status(409).json({ code: 409, message: '该申请已审核' })
  const reviewNote = String(note || '').trim().slice(0, 200) || (action === 'approve' ? '资料核验通过' : '资料不符合要求')

  db.transaction(() => {
    db.prepare(`UPDATE org_certifications SET status=?, review_note=?, reviewer_id=?, reviewed_at=datetime('now','localtime') WHERE id=?`)
      .run(action === 'approve' ? 'approved' : 'rejected', reviewNote, req.user.id, id)
    if (action === 'approve') {
      db.prepare('UPDATE users SET org_verified=1, org_name=? WHERE id=?').run(c.org_name, c.user_id)
    }
  })()
  res.json({ code: 0, message: action === 'approve' ? '已通过机构认证' : '已驳回申请' })
})

module.exports = router
