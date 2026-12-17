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
  roleRequired,
  verifiedRequired,
  hash: (p) => bcrypt.hashSync(p, 10),
  compare: (p, hash) => bcrypt.compareSync(p, hash)
}
