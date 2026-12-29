const router = require('express').Router()
const db = require('../db')
const { authRequired, authOptional, roleRequired } = require('../auth')
const { relationOf, followCounts } = require('../social')

// 本人编辑主页资料：昵称 / 个性签名 / 头像 / 隐私设置
router.patch('/me/profile', authRequired, (req, res) => {
  const b = req.body || {}
  const sets = [], params = []
  if (b.name !== undefined) {
    const name = String(b.name ?? '').trim()
    if (!name || name.length > 20) return res.status(422).json({ code: 422, message: '昵称需为 1~20 个字' })
    sets.push('name=?'); params.push(name)
  }
  if (b.bio !== undefined) {
    const bio = String(b.bio ?? '').trim()
    if (bio.length > 120) return res.status(422).json({ code: 422, message: '个性签名最多 120 个字' })
    sets.push('bio=?'); params.push(bio || null)
  }
  if (b.avatar !== undefined) {
    if (b.avatar === null || b.avatar === '') { sets.push('avatar=?'); params.push(null) }
    else {
      const m = String(b.avatar).match(/\/uploads\/([A-Za-z0-9._-]+)$/)
      if (!m) return res.status(422).json({ code: 422, message: '头像必须是本站上传的图片' })
      sets.push('avatar=?'); params.push('/uploads/' + m[1])
    }
  }
  if (b.followers_public !== undefined) {
    if (![true, false, 0, 1].includes(b.followers_public)) return res.status(422).json({ code: 422, message: '关注者公开设置不正确' })
    sets.push('followers_public=?'); params.push(b.followers_public ? 1 : 0)
  }
  if (sets.length) db.prepare(`UPDATE users SET ${sets.join(',')} WHERE id=?`).run(...params, req.user.id)
  const u = db.prepare('SELECT id,username,name,avatar,bio,followers_public,role,verified,org_verified,org_name FROM users WHERE id=?').get(req.user.id)
  u.verified = !!u.verified; u.org_verified = !!u.org_verified; u.followers_public = u.followers_public !== 0
  res.json({ code: 0, message: 'ok', data: u })
})

// 个人主页（公开）：展示该用户发布的社区动态 + 毛孩日记，不暴露手机号/身份证
// 带登录 token 时额外返回「我是否关注了 TA / TA 是否关注了我 / 还能发几条私信」
router.get('/:id/profile', authOptional, (req, res) => {
  const u = db.prepare('SELECT id,name,avatar,bio,followers_public,role,verified,org_verified,org_name,created_at FROM users WHERE id=?').get(req.params.id)
  if (!u) return res.status(404).json({ code: 404, message: '用户不存在' })
  u.verified = !!u.verified
  u.org_verified = !!u.org_verified
  u.followers_public = u.followers_public !== 0
  const posts = db.prepare(`
    SELECT p.id,p.title,p.content,p.image_path,p.tags,p.category,p.category_src,p.likes,p.created_at,
           (SELECT COUNT(*) FROM post_comments c WHERE c.post_id=p.id) AS comments
      FROM posts p WHERE p.author_id=? ORDER BY p.created_at DESC, p.id DESC LIMIT 100
  `).all(u.id)
  const updates = db.prepare(`
    SELECT up.id,up.animal_id,up.source,up.title,up.content,up.image_path,up.likes,up.created_at,
           up.pet_name,up.condition_note,up.rescue_status,up.health_info,
           a.name AS animal_name, a.type AS animal_type
      FROM updates up LEFT JOIN animals a ON a.id=up.animal_id
     WHERE up.author_id=? ORDER BY up.created_at DESC, up.id DESC LIMIT 100
  `).all(u.id)
  const counts = {
    posts: posts.length, updates: updates.length,
    likes: posts.reduce((s, p) => s + p.likes, 0) + updates.reduce((s, x) => s + x.likes, 0)
  }
  const fc = followCounts(db, u.id)
  const canSeeFollowers = u.followers_public || req.user?.id === u.id
  res.json({ code: 0, message: 'ok', data: {
    user: u, posts, updates,
    counts: { ...counts, ...fc, followers: canSeeFollowers ? fc.followers : null },
    followers: canSeeFollowers ? fc.followers : null,
    followers_hidden: !canSeeFollowers,
    following: fc.following,
    follow: relationOf(db, req.user?.id || null, u.id)
  } })
})

// 用户的社区互动记录：收藏 / 点赞 / 浏览过的帖子（按时间倒序）
router.get('/:id/interactions', authOptional, (req, res) => {
  const uid = parseInt(req.params.id)
  const u = db.prepare('SELECT id FROM users WHERE id=?').get(uid)
  if (!u) return res.status(404).json({ code: 404, message: '用户不存在' })
  const type = ['favorites', 'likes', 'views'].includes(req.query.type) ? req.query.type : 'favorites'
  const conf = type === 'favorites' ? { table: 'post_favorites', col: 'created_at' }
    : type === 'likes' ? { table: 'post_likes', col: 'created_at' }
      : { table: 'post_views', col: 'viewed_at' }
  const page = Math.max(1, parseInt(req.query.page) || 1)
  const pageSize = Math.min(50, Math.max(1, parseInt(req.query.pageSize) || 20))
  const total = db.prepare(`SELECT COUNT(*) AS n FROM ${conf.table} WHERE user_id=?`).get(uid).n
  const rows = db.prepare(`SELECT post_id, ${conf.col} AS interacted_at FROM ${conf.table}
    WHERE user_id=? ORDER BY ${conf.col} DESC, post_id DESC LIMIT ? OFFSET ?`).all(uid, pageSize, (page - 1) * pageSize)
  const ids = rows.map((r) => r.post_id)
  if (!ids.length) return res.json({ code: 0, message: 'ok', data: { list: [], total, page, pageSize, type } })
  const ph = ids.map(() => '?').join(',')
  const posts = db.prepare(`
    SELECT p.*, u.name AS author_name,
           CASE WHEN u.followers_public = 0 THEN NULL
                ELSE (SELECT COUNT(*) FROM follows f WHERE f.following_id = p.author_id) END AS author_followers,
           (SELECT COUNT(*) FROM post_comments c WHERE c.post_id = p.id) AS comments,
           (SELECT COUNT(*) FROM post_favorites pf WHERE pf.post_id = p.id) AS favorites
      FROM posts p JOIN users u ON u.id = p.author_id
     WHERE p.id IN (${ph})
  `).all(...ids)
  const pmap = new Map(posts.map((p) => [p.id, p]))
  const favStmt = db.prepare('SELECT 1 AS x FROM post_favorites WHERE user_id=? AND post_id=?')
  const likeStmt = db.prepare('SELECT 1 AS x FROM post_likes WHERE user_id=? AND post_id=?')
  const list = rows.map((r) => {
    const p = pmap.get(r.post_id)
    if (!p) return null
    return {
      ...p,
      interacted_at: r.interacted_at,
      favorited: req.user ? !!favStmt.get(req.user.id, p.id) : false,
      liked: req.user ? !!likeStmt.get(req.user.id, p.id) : false
    }
  }).filter(Boolean)
  res.json({ code: 0, message: 'ok', data: { list, total, page, pageSize, type } })
})

// 用户列表（管理员）
router.get('/', authRequired, roleRequired('admin'), (req, res) => {
  const { keyword, role, page = 1, pageSize = 10 } = req.query
  const p = parseInt(page) || 1, ps = Math.min(parseInt(pageSize) || 10, 50)
  let where = '1=1', params = []
  if (role) { where += ' AND role=?'; params.push(role) }
  if (keyword) { where += ' AND (username LIKE ? OR name LIKE ?)'; const k = '%' + keyword + '%'; params.push(k, k) }
  const total = db.prepare(`SELECT COUNT(*) n FROM users WHERE ${where}`).get(...params).n
  const list = db.prepare(`SELECT id,username,name,role,phone,disabled,created_at FROM users WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...params, ps, (p - 1) * ps)
  res.json({ code: 0, message: 'ok', data: { list, total, page: p, pageSize: ps } })
})

// 改角色 / 启用禁用（管理员，不能禁用自己）
router.patch('/:id', authRequired, roleRequired('admin'), (req, res) => {
  const id = parseInt(req.params.id)
  const b = req.body || {}
  if (id === req.user.id && b.disabled) return res.status(422).json({ code: 422, message: '不能禁用自己' })
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(id)
  if (!u) return res.status(404).json({ code: 404, message: '用户不存在' })
  const role = b.role ?? null
  const disabled = b.disabled != null ? (b.disabled ? 1 : 0) : null
  db.prepare('UPDATE users SET role=COALESCE(?,role),disabled=COALESCE(?,disabled) WHERE id=?').run(role, disabled, id)
  res.json({ code: 0, message: 'ok' })
})

module.exports = router
