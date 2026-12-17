const router = require('express').Router()
const db = require('../db')
const { authRequired, roleRequired, verifiedRequired } = require('../auth')

// 我的 / 全部救助记录
router.get('/', authRequired, roleRequired('volunteer', 'admin'), (req, res) => {
  const { mine, animal_id, page = 1, pageSize = 10 } = req.query
  const p = parseInt(page) || 1, ps = Math.min(parseInt(pageSize) || 10, 50)
  let where = '1=1', params = []
  if (mine) { where += ' AND r.rescuer_id=?'; params.push(req.user.id) }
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
  const txn = () => {
    let animalId = b.animal_id ? parseInt(b.animal_id) : null
    if (animalId) {
      const a = db.prepare('SELECT * FROM animals WHERE id=?').get(animalId)
      if (!a) throw new Error('ANIMAL_NOT_FOUND')
      if (b.health_note != null) db.prepare('UPDATE animals SET health_note=? WHERE id=?').run(b.health_note, animalId)
      if (b.vaccinated != null) db.prepare('UPDATE animals SET vaccinated=? WHERE id=?').run(b.vaccinated ? 1 : 0, animalId)
      if (b.neutered != null) db.prepare('UPDATE animals SET neutered=? WHERE id=?').run(b.neutered ? 1 : 0, animalId)
      if (b.status) db.prepare('UPDATE animals SET status=? WHERE id=?').run(b.status, animalId)
    } else {
      if (!b.name || !b.type) throw new Error('NEED_NAME_TYPE')
      const info = db.prepare('INSERT INTO animals(name,type,status,found_location,found_at,description,cover_image,created_by) VALUES(?,?,?,?,?,?,?,?)')
        .run(b.name, b.type, b.status || 'observed', b.found_location || null, b.found_at || null, b.description || null, b.cover_image || null, req.user.id)
      animalId = info.lastInsertRowid
    }
    const r = db.prepare('INSERT INTO rescue_records(animal_id,rescuer_id,action,description) VALUES(?,?,?,?)')
      .run(animalId, req.user.id, action, description || null)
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
