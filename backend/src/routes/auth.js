const router = require('express').Router()
const db = require('../db')
const { sign, authRequired, hash, compare } = require('../auth')

// 18 位身份证号校验：格式 + 末位校验码（GB 11643-1999）
function validIdCard(id) {
  if (!/^\d{17}[\dXx]$/.test(id)) return false
  const w = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]
  const codes = '10X98765432'
  let sum = 0
  for (let i = 0; i < 17; i++) sum += Number(id[i]) * w[i]
  return codes[sum % 11] === id[17].toUpperCase()
}

router.post('/register', (req, res) => {
  const { username, password, name, phone, role } = req.body || {}
  if (!username || !password || !name) return res.status(422).json({ code: 422, message: '用户名 / 密码 / 姓名必填' })
  if (String(password).length < 6) return res.status(422).json({ code: 422, message: '密码至少 6 位' })
  if (!/^1[3-9]\d{9}$/.test(String(phone || '').trim()))
    return res.status(422).json({ code: 422, message: '手机号必填，且格式不正确' })
  const ph = String(phone || '').trim()
  if (!ph) return res.status(422).json({ code: 422, message: '手机号必填（用于救助联系）' })
  if (!/^1[3-9]\d{9}$/.test(ph)) return res.status(422).json({ code: 422, message: '手机号格式不正确' })
  const r = role === 'volunteer' ? 'volunteer' : 'user'
  if (db.prepare('SELECT id FROM users WHERE username=?').get(username))
    return res.status(409).json({ code: 409, message: '用户名已存在' })
  const info = db.prepare('INSERT INTO users(username,password_hash,name,role,phone) VALUES(?,?,?,?,?)')
    .run(username, hash(password), name, r, phone || null)
  const user = db.prepare('SELECT id,username,name,role,verified FROM users WHERE id=?').get(info.lastInsertRowid)
  res.json({ code: 0, message: 'ok', data: { token: sign(user), user } })
})

router.post('/login', (req, res) => {
  const { username, password } = req.body || {}
  const u = db.prepare('SELECT * FROM users WHERE username=?').get(username || '')
  if (!u || !compare(password || '', u.password_hash))
    return res.status(401).json({ code: 401, message: '用户不存在或密码错误' })
  if (u.disabled) return res.status(403).json({ code: 403, message: '账号已被禁用' })
  const pub = { id: u.id, username: u.username, name: u.name, role: u.role, verified: !!u.verified }
  res.json({ code: 0, message: 'ok', data: { token: sign(pub), user: pub } })
})

router.get('/me', authRequired, (req, res) => {
  const u = db.prepare('SELECT id,username,name,role,phone,verified,verified_at FROM users WHERE id=?').get(req.user.id)
  if (!u) return res.status(401).json({ code: 401, message: '用户不存在' })
  u.verified = !!u.verified
  res.json({ code: 0, message: 'ok', data: u })
})

// 实名认证：平台涉及宠物生命安全，发布内容前必须完成
router.post('/verify', authRequired, (req, res) => {
  const { realName, idCard } = req.body || {}
  const rn = String(realName || '').trim()
  const ic = String(idCard || '').trim()
  if (!rn) return res.status(422).json({ code: 422, message: '请填写真实姓名' })
  if (rn.length < 2 || rn.length > 30) return res.status(422).json({ code: 422, message: '真实姓名长度不正确' })
  if (!validIdCard(ic)) return res.status(422).json({ code: 422, message: '身份证号格式不正确' })

  const u = db.prepare('SELECT id, verified FROM users WHERE id=?').get(req.user.id)
  if (!u) return res.status(401).json({ code: 401, message: '用户不存在' })
  if (u.verified) return res.status(409).json({ code: 409, message: '你已完成实名认证' })

  db.prepare("UPDATE users SET real_name=?, id_card=?, verified=1, verified_at=datetime('now','localtime') WHERE id=?")
    .run(rn, ic, u.id)
  res.json({ code: 0, message: '实名认证通过', data: { verified: true } })
})

module.exports = router
