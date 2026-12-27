const router = require('express').Router()
const db = require('../db')
const { authRequired, roleRequired, verifiedRequired } = require('../auth')
const { latitude, longitude } = require('../util')

// 我的 / 全部救助记录
// 居民也能登记救助，因此允许任何登录用户查看「自己登记的记录」；
// 不带 mine 的「查看全部」仍仅志愿者 / 管理员 / 认证机构可用，普通用户一律强制按归属过滤。
router.get('/', authRequired, (req, res) => {
  const { mine, animal_id, page = 1, pageSize = 10 } = req.query
  const p = parseInt(page) || 1, ps = Math.min(parseInt(pageSize) || 10, 50)
  const u = db.prepare('SELECT role, org_verified FROM users WHERE id=?').get(req.user.id)
  const canViewAll = ['volunteer', 'admin'].includes(u?.role) || !!u?.org_verified
  let where = '1=1', params = []
  if (mine || !canViewAll) { where += ' AND r.rescuer_id=?'; params.push(req.user.id) }
  if (animal_id) { where += ' AND r.animal_id=?'; params.push(parseInt(animal_id)) }
  const total = db.prepare(`SELECT COUNT(*) n FROM rescue_records r WHERE ${where}`).get(...params).n
  const list = db.prepare(`SELECT r.*,a.name animal_name,a.id aid,a.type FROM rescue_records r JOIN animals a ON a.id=r.animal_id
      WHERE ${where} ORDER BY r.created_at DESC LIMIT ? OFFSET ?`).all(...params, ps, (p - 1) * ps)
  res.json({ code: 0, message: 'ok', data: { list, total, page: p, pageSize: ps } })
})

// 登记救助：可为已有动物追加记录，也可一步新建动物 + 首条记录（事务）
// 任何已登录且完成实名认证的用户（居民/志愿者/管理员）均可登记
router.post('/', authRequired, verifiedRequired('登记救助涉及动物生命安全，请先完成实名认证'), (req, res) => {
  const b = req.body || {}
  const { action, description } = b
  if (!action) return res.status(422).json({ code: 422, message: '救助动作必填' })
  // 现场照片：只能使用本平台上传接口返回的 /uploads/ 路径
  const img = b.image_path && String(b.image_path).startsWith('/uploads/') ? String(b.image_path) : null
  // 宠物所处阶段 / 状况成因由机构与志愿者复核，普通居民登记一律从「待救助」开始
  const u = db.prepare('SELECT role, org_verified FROM users WHERE id=?').get(req.user.id)
  const canSetStatus = ['volunteer', 'admin'].includes(u?.role) || !!u?.org_verified
  const status = canSetStatus ? (b.status || 'observed') : 'observed'
  const txn = () => {
    let animalId = b.animal_id ? parseInt(b.animal_id) : null
    if (animalId) {
      const a = db.prepare('SELECT * FROM animals WHERE id=?').get(animalId)
      if (!a) throw new Error('ANIMAL_NOT_FOUND')
      if (b.health_note != null) db.prepare('UPDATE animals SET health_note=? WHERE id=?').run(b.health_note, animalId)
      if (b.vaccinated != null) db.prepare('UPDATE animals SET vaccinated=? WHERE id=?').run(b.vaccinated ? 1 : 0, animalId)
      if (b.neutered != null) db.prepare('UPDATE animals SET neutered=? WHERE id=?').run(b.neutered ? 1 : 0, animalId)
      if (b.status && canSetStatus) db.prepare('UPDATE animals SET status=? WHERE id=?').run(b.status, animalId)
      // 补充记录带现场图时，若动物还没有封面则顺手补上，方便在列表里看到状况
      if (img) db.prepare('UPDATE animals SET cover_image=COALESCE(cover_image,?) WHERE id=?').run(img, animalId)
      // 补充记录若带定位，更新档案坐标（方便后续直接导航到现场）
      const lat = latitude(b.latitude), lng = longitude(b.longitude)
      if (lat !== null && lng !== null) db.prepare('UPDATE animals SET latitude=?,longitude=? WHERE id=?').run(lat, lng, animalId)
    } else {
      if (!b.name || !b.type) throw new Error('NEED_NAME_TYPE')
      const tp = ['stray', 'home', 'exotic'].includes(b.topic) ? b.topic : 'stray'
      const at = ['stray', 'transfer'].includes(b.adoption_type) ? b.adoption_type : 'stray'
      const contact = at === 'transfer' ? (String(b.transfer_contact || '').trim().slice(0, 80) || null) : null
      const info = db.prepare('INSERT INTO animals(name,type,status,found_location,latitude,longitude,found_at,description,cover_image,created_by,topic,adoption_type,transfer_contact) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(b.name, b.type, status, b.found_location || null, latitude(b.latitude), longitude(b.longitude), b.found_at || null, b.description || null, img, req.user.id, tp, at, contact)
      animalId = info.lastInsertRowid
    }
    const r = db.prepare('INSERT INTO rescue_records(animal_id,rescuer_id,action,description,image_path) VALUES(?,?,?,?,?)')
      .run(animalId, req.user.id, action, description || null, img)
    return r.lastInsertRowid
  }
  try {
    const id = txn()
    res.json({ code: 0, message: 'ok', data: db.prepare('SELECT * FROM rescue_records WHERE id=?').get(id) })
  } catch (e) {
    if (e.message === 'ANIMAL_NOT_FOUND') return res.status(404).json({ code: 404, message: '动物不存在' })
    if (e.message === 'NEED_NAME_TYPE') return res.status(422).json({ code: 422, message: '新建动物需填名称和类型' })
    res.status(500).json({ code: 500, message: '操作失败' })
  }
})

module.exports = router
