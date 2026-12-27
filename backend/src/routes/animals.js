const router = require('express').Router()
const db = require('../db')
const { authRequired, roleRequired } = require('../auth')
const { latitude, longitude } = require('../util')

const TOPICS = ['stray', 'home', 'exotic']
const ADOPTION_TYPES = ['stray', 'transfer']

// 公开列表（搜索 / 筛选 / 分页）
router.get('/', (req, res) => {
  const { keyword, type, status, topic, adoption_type, page = 1, pageSize = 10 } = req.query
  const p = parseInt(page) || 1, ps = Math.min(parseInt(pageSize) || 10, 50)
  let where = '1=1', params = []
  if (status === 'all') { /* 管理端查看全部（含已结案） */ }
  else if (status) { where += ' AND status=?'; params.push(status) }
  else { where += " AND status<>'closed'" }
  // 「其他」筛选包含所有自定义异宠类型（type 字段存的是用户填写的具体类型）
  if (type === 'other') where += " AND type NOT IN ('cat','dog')"
  else if (type) { where += ' AND type=?'; params.push(type) }
  if (topic && TOPICS.includes(topic)) { where += ' AND topic=?'; params.push(topic) }
  if (adoption_type && ADOPTION_TYPES.includes(adoption_type)) { where += ' AND adoption_type=?'; params.push(adoption_type) }
  if (keyword) { where += ' AND (name LIKE ? OR description LIKE ? OR found_location LIKE ?)'; const k = '%' + keyword + '%'; params.push(k, k, k) }
  const total = db.prepare(`SELECT COUNT(*) AS n FROM animals WHERE ${where}`).get(...params).n
  const list = db.prepare(`SELECT id,name,type,status,found_location,latitude,longitude,found_at,description,health_note,vaccinated,neutered,cover_image,
      topic, adoption_type, transfer_contact,
      (SELECT COUNT(*) FROM adoption_applications a WHERE a.animal_id=animals.id AND a.status='pending') AS pending_count
      FROM animals WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...params, ps, (p - 1) * ps)
  res.json({ code: 0, message: 'ok', data: { list, total, page: p, pageSize: ps } })
})

// 各救助类别 / 领养方式数量（首页与救助类别页展示用）
router.get('/meta/summary', (req, res) => {
  const byTopic = db.prepare("SELECT topic, COUNT(*) AS n FROM animals WHERE status<>'closed' GROUP BY topic").all()
  const byAdoption = db.prepare("SELECT adoption_type, COUNT(*) AS n FROM animals WHERE status<>'closed' GROUP BY adoption_type").all()
  const topics = Object.fromEntries(TOPICS.map((t) => [t, 0]))
  const adoption = Object.fromEntries(ADOPTION_TYPES.map((t) => [t, 0]))
  for (const r of byTopic) topics[r.topic] = r.n
  for (const r of byAdoption) adoption[r.adoption_type] = r.n
  res.json({ code: 0, message: 'ok', data: { topics, adoption } })
})

// 公开详情 + 救助时间线
router.get('/:id', (req, res) => {
  const id = parseInt(req.params.id)
  const a = db.prepare('SELECT * FROM animals WHERE id=?').get(id)
  if (!a) return res.status(404).json({ code: 404, message: '动物不存在' })
  const timeline = db.prepare(`SELECT r.id,r.action,r.description,r.image_path,r.created_at,u.name AS rescuer
      FROM rescue_records r JOIN users u ON u.id=r.rescuer_id WHERE r.animal_id=? ORDER BY r.created_at DESC`).all(id)
  const pending = db.prepare("SELECT COUNT(*) AS n FROM adoption_applications WHERE animal_id=? AND status='pending'").get(id).n
  const lastFollowup = db.prepare('SELECT due_date,done_date,result FROM followups WHERE animal_id=? ORDER BY id DESC LIMIT 1').get(id)
  res.json({ code: 0, message: 'ok', data: { ...a, timeline, pendingCount: pending, lastFollowup } })
})

// 新增档案（管理员）
router.post('/', authRequired, roleRequired('admin'), (req, res) => {
  const { name, type, status, found_location, latitude: lat, longitude: lng, found_at, description, health_note, vaccinated, neutered, cover_image,
          topic, adoption_type, transfer_contact } = req.body || {}
  if (!name || !type) return res.status(422).json({ code: 422, message: '名称和类型必填' })
  const tp = TOPICS.includes(topic) ? topic : 'stray'
  const at = ADOPTION_TYPES.includes(adoption_type) ? adoption_type : 'stray'
  const info = db.prepare('INSERT INTO animals(name,type,status,found_location,latitude,longitude,found_at,description,health_note,vaccinated,neutered,cover_image,created_by,topic,adoption_type,transfer_contact) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(name, type, status || 'observed', found_location || null, latitude(lat), longitude(lng), found_at || null, description || null, health_note || null, vaccinated ? 1 : 0, neutered ? 1 : 0, cover_image || null, req.user.id,
      tp, at, at === 'transfer' ? (String(transfer_contact || '').trim().slice(0, 80) || null) : null)
  res.json({ code: 0, message: 'ok', data: db.prepare('SELECT * FROM animals WHERE id=?').get(info.lastInsertRowid) })
})

// 修改档案 / 状态（管理员）
router.put('/:id', authRequired, roleRequired('admin'), (req, res) => {
  const id = parseInt(req.params.id)
  const a = db.prepare('SELECT * FROM animals WHERE id=?').get(id)
  if (!a) return res.status(404).json({ code: 404, message: '动物不存在' })
  const b = req.body || {}
  const tp = TOPICS.includes(b.topic) ? b.topic : a.topic
  const at = ADOPTION_TYPES.includes(b.adoption_type) ? b.adoption_type : a.adoption_type
  const contact = at === 'transfer'
    ? (b.transfer_contact !== undefined ? String(b.transfer_contact || '').trim().slice(0, 80) || null : a.transfer_contact)
    : null
  db.prepare('UPDATE animals SET name=?,type=?,status=?,found_location=?,latitude=?,longitude=?,found_at=?,description=?,health_note=?,vaccinated=?,neutered=?,cover_image=?,topic=?,adoption_type=?,transfer_contact=? WHERE id=?')
    .run(b.name ?? a.name, b.type ?? a.type, b.status ?? a.status, b.found_location ?? a.found_location,
      b.latitude !== undefined ? latitude(b.latitude) : a.latitude,
      b.longitude !== undefined ? longitude(b.longitude) : a.longitude,
      b.found_at ?? a.found_at,
      b.description ?? a.description, b.health_note ?? a.health_note, (b.vaccinated ?? a.vaccinated) ? 1 : 0, (b.neutered ?? a.neutered) ? 1 : 0, b.cover_image ?? a.cover_image,
      tp, at, contact, id)
  res.json({ code: 0, message: 'ok', data: db.prepare('SELECT * FROM animals WHERE id=?').get(id) })
})

// 删除（管理员，存在申请/回访时禁止）
router.delete('/:id', authRequired, roleRequired('admin'), (req, res) => {
  const id = parseInt(req.params.id)
  const apps = db.prepare('SELECT COUNT(*) n FROM adoption_applications WHERE animal_id=?').get(id).n
  const fu = db.prepare('SELECT COUNT(*) n FROM followups WHERE animal_id=?').get(id).n
  if (apps || fu) return res.status(409).json({ code: 409, message: '该动物存在申请或回访记录，无法删除' })
  db.prepare('DELETE FROM rescue_records WHERE animal_id=?').run(id)
  db.prepare('DELETE FROM animals WHERE id=?').run(id)
  res.json({ code: 0, message: 'ok' })
})

module.exports = router
