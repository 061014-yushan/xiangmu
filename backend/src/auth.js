const jwt = require('jsonwebtoken')
const bcrypt = require('bcryptjs')

const SECRET = process.env.JWT_SECRET || 'straypet_dev_secret_change_me'

function sign(user) {
  return jwt.sign({ id: user.id, username: user.username, role: user.role }, SECRET, { expiresIn: '7d' })
}

function authRequired(req, res, next) {
  const h = req.headers.authorization || ''
  const token = h.startsWith('Bearer ') ? h.slice(7) : null
  if (!token) return res.status(401).json({ code: 401, message: '未登录' })
  try {
    const p = jwt.verify(token, SECRET)
    req.user = p
    next()
  } catch (e) {
    return res.status(401).json({ code: 401, message: '登录已过期，请重新登录' })
  }
}

// 可选登录：带了有效 token 就解析出 req.user，没带或过期也放行（用于公开接口补充「我是否已关注」等个性化信息）
function authOptional(req, res, next) {
  const h = req.headers.authorization || ''
  const token = h.startsWith('Bearer ') ? h.slice(7) : null
  if (token) {
    try { req.user = jwt.verify(token, SECRET) } catch (e) { /* 游客视角 */ }
  }
  next()
}

// msg 可定制提示语（如"登记救助"场景）；统一返回 needVerify 供前端引导实名
function verifiedRequired(msg = '涉及宠物安全，请先完成实名认证') {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ code: 401, message: '未登录' })
    const db = require('./db')
    const u = db.prepare('SELECT verified FROM users WHERE id=?').get(req.user.id)
    if (!u || !u.verified)
      return res.status(403).json({ code: 403, message: msg, needVerify: true })
    next()
  }
}

function roleRequired(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ code: 401, message: '未登录' })
    if (!roles.includes(req.user.role)) return res.status(403).json({ code: 403, message: '无权限执行该操作' })
    next()
  }
}

module.exports = {
  sign,
  authRequired,
  authOptional,
  roleRequired,
  verifiedRequired,
  hash: (p) => bcrypt.hashSync(p, 10),
  compare: (p, hash) => bcrypt.compareSync(p, hash)
}
