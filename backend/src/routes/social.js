const router = require('express').Router()
const db = require('../db')
const { authRequired, authOptional } = require('../auth')
const { relationOf, buildRelation } = require('../social')

const PUBLIC_USER_COLS = 'id,name,role,verified,org_verified,org_name,created_at'

function publicUser(id) {
  const u = db.prepare(`SELECT ${PUBLIC_USER_COLS} FROM users WHERE id=?`).get(id)
  if (!u) return null
  u.verified = !!u.verified
  u.org_verified = !!u.org_verified
  return u
}

function activeUser(id) {
  return db.prepare('SELECT id,disabled,followers_public FROM users WHERE id=?').get(id)
}

function pageParams(query) {
  const page = Math.max(1, parseInt(query.page) || 1)
  const pageSize = Math.min(50, Math.max(1, parseInt(query.pageSize) || 20))
  return { page, pageSize, offset: (page - 1) * pageSize }
}

// 关注某人（幂等）
router.post('/users/:id/follow', authRequired, (req, res) => {
  const targetId = parseInt(req.params.id)
  if (!targetId) return res.status(404).json({ code: 404, message: '用户不存在' })
  if (targetId === req.user.id) return res.status(422).json({ code: 422, message: '不能关注自己' })
  const target = activeUser(targetId)
  if (!target || target.disabled) return res.status(404).json({ code: 404, message: '用户不存在' })
  db.prepare('INSERT OR IGNORE INTO follows(follower_id, following_id) VALUES(?,?)').run(req.user.id, targetId)
  const followers = db.prepare('SELECT COUNT(*) AS n FROM follows WHERE following_id=?').get(targetId).n
  res.json({ code: 0, message: '已关注', data: { following: true, followers, relation: relationOf(db, req.user.id, targetId) } })
})

// 取消关注（幂等）
router.delete('/users/:id/follow', authRequired, (req, res) => {
  const targetId = parseInt(req.params.id)
  if (!targetId) return res.status(404).json({ code: 404, message: '用户不存在' })
  if (targetId === req.user.id) return res.status(422).json({ code: 422, message: '不能取消关注自己' })
  const target = activeUser(targetId)
  if (!target) return res.status(404).json({ code: 404, message: '用户不存在' })
  db.prepare('DELETE FROM follows WHERE follower_id=? AND following_id=?').run(req.user.id, targetId)
  const followers = db.prepare('SELECT COUNT(*) AS n FROM follows WHERE following_id=?').get(targetId).n
  res.json({ code: 0, message: '已取消关注', data: { following: false, followers, relation: relationOf(db, req.user.id, targetId) } })
})

// 我关注了哪些人（只返回 id 列表，供社区帖子卡片快速判断关注状态）
router.get('/users/me/following-ids', authRequired, (req, res) => {
  const rows = db.prepare('SELECT following_id FROM follows WHERE follower_id=?').all(req.user.id)
  res.json({ code: 0, message: 'ok', data: { ids: rows.map((r) => r.following_id) } })
})

// 关注列表（公开）：某人的粉丝 / 某人关注的人
function followListHandler(kind) {
  return (req, res) => {
    const userId = parseInt(req.params.id)
    const target = activeUser(userId)
    if (!target) return res.status(404).json({ code: 404, message: '用户不存在' })
    const { page, pageSize, offset } = pageParams(req.query)
    const isFollowers = kind === 'followers'
    if (isFollowers && target.followers_public === 0 && req.user?.id !== userId) {
      return res.status(403).json({ code: 403, message: '该用户未公开关注者列表' })
    }
    const whereCol = isFollowers ? 'following_id' : 'follower_id'
    const pickCol = isFollowers ? 'follower_id' : 'following_id'
    const total = db.prepare(`SELECT COUNT(*) AS n FROM follows WHERE ${whereCol}=?`).get(userId).n
    const rows = db.prepare(
      `SELECT ${pickCol} AS uid, created_at FROM follows WHERE ${whereCol}=?
        ORDER BY created_at DESC, ${pickCol} DESC LIMIT ? OFFSET ?`
    ).all(userId, pageSize, offset)
    const checkFollow = db.prepare('SELECT 1 AS x FROM follows WHERE follower_id=? AND following_id=?')
    const list = rows.map((r) => {
      const u = publicUser(r.uid)
      if (!u) return null
      const is_following = req.user ? !!checkFollow.get(req.user.id, u.id) : false
      return { ...u, followed_at: r.created_at, is_following }
    }).filter(Boolean)
    res.json({ code: 0, message: 'ok', data: { list, total, page, pageSize } })
  }
}
router.get('/users/:id/followers', authOptional, followListHandler('followers'))
router.get('/users/:id/following', authOptional, followListHandler('following'))

// ---------- 私信 ----------

// 未读消息数（导航角标）
router.get('/messages/unread', authRequired, (req, res) => {
  const n = db.prepare('SELECT COUNT(*) AS n FROM messages WHERE receiver_id=? AND is_read=0').get(req.user.id).n
  res.json({ code: 0, message: 'ok', data: { count: n } })
})

// 会话列表：按最后一条消息倒序
router.get('/messages/conversations', authRequired, (req, res) => {
  const me = req.user.id
  const rows = db.prepare(
    'SELECT id,sender_id,receiver_id,content,is_read,created_at FROM messages WHERE sender_id=? OR receiver_id=? ORDER BY id DESC'
  ).all(me, me)
  const peerMap = new Map()
  for (const m of rows) {
    const peer = m.sender_id === me ? m.receiver_id : m.sender_id
    let item = peerMap.get(peer)
    if (!item) {
      item = { peer, last: m, unread: 0, received: 0 }
      peerMap.set(peer, item)
    }
    if (m.receiver_id === me) {
      if (!m.is_read) item.unread += 1
      item.received += 1
    }
  }
  const followingSet = new Set(db.prepare('SELECT following_id FROM follows WHERE follower_id=?').all(me).map((r) => r.following_id))
  const followerSet = new Set(db.prepare('SELECT follower_id FROM follows WHERE following_id=?').all(me).map((r) => r.follower_id))
  const sentRows = db.prepare('SELECT receiver_id, COUNT(*) AS n FROM messages WHERE sender_id=? GROUP BY receiver_id').all(me)
  const sentMap = new Map(sentRows.map((r) => [r.receiver_id, r.n]))

  const list = []
  for (const item of peerMap.values()) {
    const user = publicUser(item.peer)
    if (!user) continue
    const lastSender = item.last.sender_id === me ? 'me' : 'them'
    const rel = buildRelation(
      followingSet.has(item.peer), followerSet.has(item.peer), sentMap.get(item.peer) || 0,
      lastSender, item.received > 0
    )
    list.push({
      user,
      last_message: {
        id: item.last.id, sender_id: item.last.sender_id, receiver_id: item.last.receiver_id,
        content: item.last.content, is_read: !!item.last.is_read, created_at: item.last.created_at
      },
      unread: item.unread,
      ...rel
    })
  }
  const total_unread = list.reduce((s, c) => s + c.unread, 0)
  res.json({ code: 0, message: 'ok', data: { list, total_unread } })
})

// 与某人的私信会话：返回对方资料 + 当前关系/额度 + 全部消息（并把对方发来的未读标为已读）
router.get('/messages/with/:id', authRequired, (req, res) => {
  const me = req.user.id
  const targetId = parseInt(req.params.id)
  if (!targetId) return res.status(404).json({ code: 404, message: '用户不存在' })
  if (targetId === me) return res.status(422).json({ code: 422, message: '不能给自己发私信' })
  const target = activeUser(targetId)
  const user = target && !target.disabled ? publicUser(targetId) : null
  if (!user) return res.status(404).json({ code: 404, message: '用户不存在' })

  db.prepare('UPDATE messages SET is_read=1 WHERE sender_id=? AND receiver_id=? AND is_read=0').run(targetId, me)
  const rows = db.prepare(
    'SELECT id,sender_id,receiver_id,content,is_read,created_at FROM messages WHERE sender_id=? OR receiver_id=? ORDER BY id ASC'
  ).all(me, me)
  const messages = rows
    .filter((m) => (m.sender_id === me && m.receiver_id === targetId) || (m.sender_id === targetId && m.receiver_id === me))
    .map((m) => ({ ...m, is_read: !!m.is_read }))
  res.json({ code: 0, message: 'ok', data: { user, relation: relationOf(db, me, targetId), messages } })
})

// 发送私信：主动发起需已关注对方；对方给你发过消息即可回复。
// 未互关时一轮只能发 1 条（发完等对方回复才能继续）；互关后不限条数。
router.post('/messages', authRequired, (req, res) => {
  const me = req.user.id
  const body = req.body || {}
  const receiverId = parseInt(body.receiver_id)
  const content = String(body.content == null ? '' : body.content).trim()
  if (!receiverId) return res.status(422).json({ code: 422, message: '收件人不能为空' })
  if (receiverId === me) return res.status(422).json({ code: 422, message: '不能给自己发私信' })
  if (!content) return res.status(422).json({ code: 422, message: '消息内容不能为空' })
  if (content.length > 500) return res.status(422).json({ code: 422, message: '消息最多 500 字' })
  const target = activeUser(receiverId)
  if (!target || target.disabled) return res.status(404).json({ code: 404, message: '用户不存在' })

  // 校验 + 写入放在同一个事务里，避免并发下突破「单向关注一轮只能 1 条」的限制
  const tx = db.transaction(() => {
    const rel = relationOf(db, me, receiverId)
    if (!rel.can_send) {
      if (rel.reason === 'waiting_reply') {
        return { error: { status: 403, body: { code: 403, message: '你已发送消息，等待对方回复后才能继续发送', waitingReply: true, limitReached: true, reason: 'waiting_reply', relation: rel } } }
      }
      if (!rel.is_following) {
        return { error: { status: 403, body: { code: 403, message: '请先关注对方再发送私信', needFollow: true, reason: rel.follows_me ? 'follow_back' : 'need_follow', relation: rel } } }
      }
      return { error: { status: 403, body: { code: 403, message: '暂时无法发送，请稍后再试', reason: rel.reason, relation: rel } } }
    }
    const info = db.prepare('INSERT INTO messages(sender_id,receiver_id,content) VALUES(?,?,?)').run(me, receiverId, content)
    const row = db.prepare('SELECT id,sender_id,receiver_id,content,is_read,created_at FROM messages WHERE id=?').get(info.lastInsertRowid)
    return { message: { ...row, is_read: !!row.is_read }, relation: relationOf(db, me, receiverId) }
  })
  const out = tx()
  if (out.error) return res.status(out.error.status).json(out.error.body)
  res.json({ code: 0, message: '发送成功', data: out })
})

module.exports = router
