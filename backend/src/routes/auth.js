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
  const { username, password, name, phone, role, realName, idCard } = req.body || {}
  if (!username || !password || !name) return res.status(422).json({ code: 422, message: '用户名 / 密码 / 姓名必填' })
  if (String(password).length < 6) return res.status(422).json({ code: 422, message: '密码至少 6 位' })
  const ph = String(phone || '').trim()
  if (!ph) return res.status(422).json({ code: 422, message: '手机号必填（用于救助联系）' })
  if (!/^1[3-9]\d{9}$/.test(ph)) return res.status(422).json({ code: 422, message: '手机号格式不正确' })
  const r = role === 'volunteer' ? 'volunteer' : 'user'
  if (db.prepare('SELECT id FROM users WHERE username=?').get(username))
    return res.status(409).json({ code: 409, message: '用户名已存在' })

  // 可选实名信息：填了合法姓名+身份证即视为已认证；
  // 若该身份证在平台已有实名记录，直接复用，不再让用户重复走一次认证流程
  const rn = String(realName || '').trim()
  const ic = String(idCard || '').trim()
  const hasIdentity = !!rn && !!ic
  if (hasIdentity) {
    if (rn.length < 2 || rn.length > 30) return res.status(422).json({ code: 422, message: '真实姓名长度不正确' })
    if (!validIdCard(ic)) return res.status(422).json({ code: 422, message: '身份证号格式不正确' })
  }
  const verifiedUser = ic
    ? db.prepare('SELECT real_name FROM users WHERE id_card=? AND verified=1 ORDER BY id LIMIT 1').get(ic)
    : null
  const finalRealName = verifiedUser ? verifiedUser.real_name : (rn || null)
  const verified = hasIdentity ? 1 : 0

  const info = db.prepare(`INSERT INTO users(username,password_hash,name,role,phone,real_name,id_card,verified,verified_at)
      VALUES(?,?,?,?,?,?,?,?, CASE WHEN ?=1 THEN datetime('now','localtime') ELSE NULL END)`)
    .run(username, hash(password), name, r, ph, finalRealName, ic || null, verified, verified)
  const user = db.prepare('SELECT id,username,name,role,verified,org_verified,org_name FROM users WHERE id=?').get(info.lastInsertRowid)
  user.verified = !!user.verified
  user.org_verified = !!user.org_verified
  res.json({ code: 0, message: verifiedUser ? '该身份已实名，已自动同步，无需重复认证' : 'ok', data: { token: sign(user), user } })
})

router.post('/login', (req, res) => {
  const { username, password } = req.body || {}
  const u = db.prepare('SELECT * FROM users WHERE username=?').get(username || '')
  if (!u || !compare(password || '', u.password_hash))
    return res.status(401).json({ code: 401, message: '用户不存在或密码错误' })
  if (u.disabled) return res.status(403).json({ code: 403, message: '账号已被禁用' })
  const pub = { id: u.id, username: u.username, name: u.name, role: u.role, verified: !!u.verified,
                org_verified: !!u.org_verified, org_name: u.org_name || null,
                avatar: u.avatar || null, bio: u.bio || null,
                followers_public: u.followers_public !== 0 }
  res.json({ code: 0, message: 'ok', data: { token: sign(pub), user: pub } })
})

router.get('/me', authRequired, (req, res) => {
  const u = db.prepare('SELECT id,username,name,avatar,bio,followers_public,role,phone,verified,verified_at,org_verified,org_name FROM users WHERE id=?').get(req.user.id)
  if (!u) return res.status(401).json({ code: 401, message: '用户不存在' })
  u.verified = !!u.verified
  u.org_verified = !!u.org_verified
  u.followers_public = u.followers_public !== 0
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

  // 防重复认证：该身份证已在平台完成过实名，直接复用身份信息，无需用户重复提交
  const dup = db.prepare('SELECT real_name FROM users WHERE id_card=? AND verified=1 AND id<>? LIMIT 1').get(ic, u.id)
  if (dup) {
    db.prepare("UPDATE users SET real_name=?, id_card=?, verified=1, verified_at=datetime('now','localtime') WHERE id=?")
      .run(dup.real_name, ic, u.id)
    return res.json({ code: 0, message: '该身份已完成实名认证，已自动同步，无需重复认证', data: { verified: true, reused: true } })
  }

  db.prepare("UPDATE users SET real_name=?, id_card=?, verified=1, verified_at=datetime('now','localtime') WHERE id=?")
    .run(rn, ic, u.id)
  res.json({ code: 0, message: '实名认证通过', data: { verified: true } })
})

module.exports = router
