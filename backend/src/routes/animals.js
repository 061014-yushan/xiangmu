const router = require('express').Router()
const db = require('../db')
const { authRequired, roleRequired } = require('../auth')

// 公开列表（搜索 / 筛选 / 分页）
router.get('/', (req, res) => {
  const { keyword, type, status, page = 1, pageSize = 10 } = req.query
  const p = parseInt(page) || 1, ps = Math.min(parseInt(pageSize) || 10, 50)
  let where = '1=1', params = []
  if (status) { where += ' AND status=?'; params.push(status) }
  else { where += " AND status<>'closed'" }
  if (type) { where += ' AND type=?'; params.push(type) }
  if (keyword) { where += ' AND (name LIKE ? OR description LIKE ? OR found_location LIKE ?)'; const k = '%' + keyword + '%'; params.push(k, k, k) }
  const total = db.prepare(`SELECT COUNT(*) AS n FROM animals WHERE ${where}`).get(...params).n
  const list = db.prepare(`SELECT id,name,type,status,found_location,found_at,description,health_note,vaccinated,neutered,cover_image,
      (SELECT COUNT(*) FROM adoption_applications a WHERE a.animal_id=animals.id AND a.status='pending') AS pending_count
      FROM animals WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...params, ps, (p - 1) * ps)
  res.json({ code: 0, message: 'ok', data: { list, total, page: p, pageSize: ps } })
})

// 公开详情 + 救助时间线
router.get('/:id', (req, res) => {
  const id = parseInt(req.params.id)
  const a = db.prepare('SELECT * FROM animals WHERE id=?').get(id)
  if (!a) return res.status(404).json({ code: 404, message: '动物不存在' })
  const timeline = db.prepare(`SELECT r.action,r.description,r.created_at,u.name AS rescuer
      FROM rescue_records r JOIN users u ON u.id=r.rescuer_id WHERE r.animal_id=? ORDER BY r.created_at DESC`).all(id)
  const pending = db.prepare("SELECT COUNT(*) AS n FROM adoption_applications WHERE animal_id=? AND status='pending'").get(id).n
  const lastFollowup = db.prepare('SELECT due_date,done_date,result FROM followups WHERE animal_id=? ORDER BY id DESC LIMIT 1').get(id)
  res.json({ code: 0, message: 'ok', data: { ...a, timeline, pendingCount: pending, lastFollowup } })
})

// 新增档案（管理员）
router.post('/', authRequired, roleRequired('admin'), (req, res) => {
  const { name, type, status, found_location, found_at, description, health_note, vaccinated, neutered, cover_image } = req.body || {}
  if (!name || !type) return res.status(422).json({ code: 422, message: '名称和类型必填' })
  const info = db.prepare('INSERT INTO animals(name,type,status,found_location,found_at,description,health_note,vaccinated,neutered,cover_image,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
    .run(name, type, status || 'observed', found_location || null, found_at || null, description || null, health_note || null, vaccinated ? 1 : 0, neutered ? 1 : 0, cover_image || null, req.user.id)
  res.json({ code: 0, message: 'ok', data: db.prepare('SELECT * FROM animals WHERE id=?').get(info.lastInsertRowid) })
})

// 修改档案 / 状态（管理员）
router.put('/:id', authRequired, roleRequired('admin'), (req, res) => {
  const id = parseInt(req.params.id)
  const a = db.prepare('SELECT * FROM animals WHERE id=?').get(id)
  if (!a) return res.status(404).json({ code: 404, message: '动物不存在' })
  const b = req.body || {}
  db.prepare('UPDATE animals SET name=?,type=?,status=?,found_location=?,found_at=?,description=?,health_note=?,vaccinated=?,neutered=?,cover_image=? WHERE id=?')
    .run(b.name ?? a.name, b.type ?? a.type, b.status ?? a.status, b.found_location ?? a.found_location, b.found_at ?? a.found_at,
      b.description ?? a.description, b.health_note ?? a.health_note, (b.vaccinated ?? a.vaccinated) ? 1 : 0, (b.neutered ?? a.neutered) ? 1 : 0, b.cover_image ?? a.cover_image, id)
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
