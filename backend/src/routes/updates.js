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

const TOPICS = ['stray', 'home', 'exotic']

// 1. 列表（source=center|adopter 筛选，可按动物 / 专题筛选）
router.get('/updates', (req, res) => {
  const { source, animal_id, topic, page = 1, pageSize = 10 } = req.query
  const p = parseInt(page) || 1
  const ps = Math.min(parseInt(pageSize) || 10, 50)
  let where = '1=1', params = []
  if (source === 'center' || source === 'adopter') { where += ' AND u.source=?'; params.push(source) }
  if (topic && TOPICS.includes(topic)) { where += ' AND u.topic=?'; params.push(topic) }
  if (animal_id) { where += ' AND u.animal_id=?'; params.push(parseInt(animal_id)) }
  const total = db.prepare(`SELECT COUNT(*) AS n FROM updates u WHERE ${where}`).get(...params).n
  const list = db.prepare(`${SELECT} WHERE ${where} ORDER BY u.created_at DESC, u.id DESC LIMIT ? OFFSET ?`)
    .all(...params, ps, (p - 1) * ps)
  res.json({ code: 0, message: 'ok', data: { list, total, page: p, pageSize: ps } })
})

// 救助进展枚举（机构动态）
const RESCUE_STATUS = ['接回救助', '隔离观察', '治疗中', '康复中', '待领养', '已领养']

// 2. 发布（需登录 + 已实名；救助中心动态仅认证机构 / 志愿者 / 管理员）
router.post('/updates', authRequired, verifiedRequired('分享毛孩近况涉及动物信息，请先完成实名认证'), (req, res) => {
  const { animal_id, title, content, image_path, source, topic,
          pet_name, condition_note, rescue_status, health_info } = req.body || {}
  const t = String(title || '').trim()
  if (!t) return res.status(422).json({ code: 422, message: '标题不能为空' })
  if (t.length > 60) return res.status(422).json({ code: 422, message: '标题最多 60 字' })

  // 窗口归属：前端指定优先；未指定时按角色推断（认证机构 / 志愿者 / 管理员 → 救助中心）
  const org = db.prepare('SELECT org_verified FROM users WHERE id=?').get(req.user.id)
  const isOrg = !!org?.org_verified
  const isStaff = ['volunteer', 'admin'].includes(req.user.role)
  let src
  if (source === 'center' || source === 'adopter') src = source
  else src = (isStaff || isOrg) ? 'center' : 'adopter'
  if (src === 'center' && !isStaff && !isOrg)
    return res.status(403).json({ code: 403, message: '救助中心动态仅认证机构 / 志愿者可发布，可在个人中心申请企业认证' })

  let linkedTopic = null
  if (animal_id) {
    const a = db.prepare('SELECT id, topic FROM animals WHERE id=?').get(parseInt(animal_id))
    if (!a) return res.status(404).json({ code: 404, message: '关联的动物不存在' })
    linkedTopic = a.topic
  }
  // 专题：显式传入优先；否则跟随关联动物；都没有则归为流浪宠物
  const updTopic = TOPICS.includes(topic) ? topic : (linkedTopic || 'stray')

  // 机构动态专属字段：宠物称呼、病况、救助进展、体检项（JSON 字符串）
  let pet = null, cond = null, rstatus = null, health = null
  if (src === 'center') {
    pet = String(pet_name || '').trim().slice(0, 30) || null
    cond = String(condition_note || '').trim().slice(0, 200) || null
    rstatus = RESCUE_STATUS.includes(rescue_status) ? rescue_status : null
    let h = health_info
    if (typeof h === 'string') { try { h = JSON.parse(h) } catch { h = null } }
    if (h && typeof h === 'object' && !Array.isArray(h)) {
      const pick = (v) => String(v == null ? '' : v).trim().slice(0, 60)
      health = JSON.stringify({ vaccinated: pick(h.vaccinated), cold: pick(h.cold),
                                overall: pick(h.overall), issues: pick(h.issues) })
    }
  }

  const info = db.prepare(
    `INSERT INTO updates(animal_id, author_id, source, title, content, image_path,
                         pet_name, condition_note, rescue_status, health_info, topic)
     VALUES(?,?,?,?,?,?,?,?,?,?,?)`
  ).run(animal_id ? parseInt(animal_id) : null, req.user.id, src, t, String(content || '').trim(),
       image_path || null, pet, cond, rstatus, health, updTopic)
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
