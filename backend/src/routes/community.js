const router = require('express').Router()
const db = require('../db')
const { authRequired, authOptional, verifiedRequired } = require('../auth')

// ---------- 宠物分类体系 ----------
const CATEGORIES = ['猫咪', '狗狗', '兔子', '鸟类', '爬宠', '其他']
const TAG_RULES = [
  { category: '猫咪', words: ['猫', '橘猫', '狸花', '英短', '缅因', '布偶', '三花', '奶牛猫', '小奶猫'] },
  { category: '狗狗', words: ['狗', '柴犬', '柯基', '金毛', '泰迪', '边牧', '哈士奇', '萨摩耶', '中华田园犬', '小奶狗'] },
  { category: '兔子', words: ['兔', '垂耳兔', '侏儒兔', '垂耳'] },
  { category: '鸟类', words: ['鸟', '鹦鹉', '玄凤', '虎皮', '鸽子', '画眉', '文鸟'] },
  { category: '爬宠', words: ['蛇', '龟', '蜥蜴', '守宫', '变色龙', '鬃狮', '陆龟', '乌龟'] }
]

// 从 #小猫#小区门口 这样的标签串里提取分类
function classifyByTags(tagsStr) {
  for (const tag of tagsStr.split(',').map((t) => t.trim()).filter(Boolean)) {
    for (const rule of TAG_RULES) {
      if (rule.words.some((w) => tag.includes(w))) return rule.category
    }
  }
  return null
}

// 图片宠物识别（演示实现）：
// 真实场景可对接腾讯云 AI / 百度 AI 的"宠物识别"接口，这里按图片文件名
// 做确定性模拟，保证同一张图每次识别结果一致，方便演示与答辩。
function classifyByImage(imageName) {
  let h = 2166136261
  for (let i = 0; i < imageName.length; i++) {
    h ^= imageName.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  const pool = ['猫咪', '猫咪', '狗狗', '狗狗', '兔子', '鸟类', '爬宠']
  return pool[h % pool.length]
}

// 解析用户输入 "#小猫#小区门口" → ["小猫","小区门口"]
function parseTags(input) {
  return String(input || '')
    .split(/[#\s,，]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 8)
}

const POST_SELECT = `
  SELECT p.*, u.name AS author_name,
         CASE WHEN u.followers_public = 0 THEN NULL
              ELSE (SELECT COUNT(*) FROM follows f WHERE f.following_id = p.author_id) END AS author_followers,
         (SELECT COUNT(*) FROM post_comments c WHERE c.post_id = p.id) AS comments,
         (SELECT COUNT(*) FROM post_favorites pv WHERE pv.post_id = p.id) AS favorites
    FROM posts p
    JOIN users u ON u.id = p.author_id
`

// 给帖子附加当前用户是否已收藏 / 已点赞
function attachUserFlags(req, posts) {
  if (!req.user) return posts.map((p) => ({ ...p, favorited: false, liked: false }))
  const favStmt = db.prepare('SELECT 1 AS x FROM post_favorites WHERE user_id=? AND post_id=?')
  const likeStmt = db.prepare('SELECT 1 AS x FROM post_likes WHERE user_id=? AND post_id=?')
  return posts.map((p) => ({
    ...p,
    favorited: !!favStmt.get(req.user.id, p.id),
    liked: !!likeStmt.get(req.user.id, p.id)
  }))
}

const COMMENT_SELECT = `
  SELECT c.id, c.author_id, c.content, c.likes, c.created_at, u.name AS author_name
    FROM post_comments c JOIN users u ON u.id = c.author_id
`

// 评论热度：点赞数 + 时间衰减
// 新评论有新鲜度加成会短暂靠前；长时间无人点赞则随分母增大逐渐下沉，
// 高赞评论因点赞权重长期留在上方，新评论与热评共同占据头部。
function hotScore(c) {
  const t = new Date(String(c.created_at).replace(' ', 'T')).getTime()
  const ageHours = Math.max(0, (Date.now() - (isNaN(t) ? 0 : t)) / 3600000)
  return (Number(c.likes || 0) * 6 + 2) / Math.pow(ageHours + 2, 1.2)
}
function sortComments(rows) {
  return rows.sort((a, b) => hotScore(b) - hotScore(a) || b.id - a.id)
}
function commentsOf(postId, viewerId) {
  const rows = db.prepare(`${COMMENT_SELECT} WHERE c.post_id=? ORDER BY c.created_at DESC, c.id DESC LIMIT 100`).all(postId)
  const likedStmt = viewerId ? db.prepare('SELECT 1 AS x FROM comment_likes WHERE comment_id=? AND user_id=?') : null
  const dislikedStmt = viewerId ? db.prepare('SELECT 1 AS x FROM comment_dislikes WHERE comment_id=? AND user_id=?') : null
  for (const r of rows) {
    r.liked = likedStmt ? !!likedStmt.get(r.id, viewerId) : false
    r.disliked = dislikedStmt ? !!dislikedStmt.get(r.id, viewerId) : false
  }
  return sortComments(rows)
}

// ---------- 接口 ----------

// 1. 分类卡片聚合：每个分类的帖子数/讨论热度/封面（取该分类讨论最高的帖子图）
router.get('/community/categories', (req, res) => {
  const rows = db.prepare(`
    SELECT p.category,
           COUNT(*) AS posts,
           COALESCE(SUM(p.likes), 0) AS likes,
           (SELECT COUNT(*) FROM post_comments c JOIN posts pp ON pp.id = c.post_id
              WHERE pp.category = p.category) AS comments,
           (SELECT image_path FROM posts t
              WHERE t.category = p.category AND t.image_path IS NOT NULL
              ORDER BY (t.likes + (SELECT COUNT(*) FROM post_comments cc WHERE cc.post_id = t.id)) DESC,
                       t.id DESC LIMIT 1) AS cover
      FROM posts p
     GROUP BY p.category
  `).all()
  const map = Object.fromEntries(rows.map((r) => [r.category, r]))
  const list = CATEGORIES.map((cat) => {
    const r = map[cat]
    const posts = r ? r.posts : 0
    const likes = r ? r.likes : 0
    const comments = r ? r.comments : 0
    return {
      category: cat, posts, likes, comments,
      heat: likes + comments,
      cover: r && r.cover ? r.cover : null
    }
  }).filter((c) => c.posts > 0)
  // 热度高排前面，封面缺失的排后面
  list.sort((a, b) => (b.cover ? 1 : 0) - (a.cover ? 1 : 0) || b.heat - a.heat)
  res.json({ code: 0, message: 'ok', data: { list } })
})

// 2. 帖子列表（支持 category / tag / 关键词过滤 + 分页）
router.get('/community/posts', authOptional, (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1)
  const pageSize = Math.min(50, Math.max(1, parseInt(req.query.pageSize) || 10))
  const { category, tag, kw } = req.query
  const where = []
  const params = []
  if (category && category !== '全部') { where.push('p.category = ?'); params.push(category) }
  if (tag) { where.push("p.tags LIKE ?"); params.push(`%${tag}%`) }
  if (kw) { where.push('(p.title LIKE ? OR p.content LIKE ?)'); params.push(`%${kw}%`, `%${kw}%`) }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''

  const total = db.prepare(`SELECT COUNT(*) AS n FROM posts p ${whereSql}`).get(...params).n
  const rows = db.prepare(`${POST_SELECT} ${whereSql}
    ORDER BY (p.likes + (SELECT COUNT(*) FROM post_comments c2 WHERE c2.post_id = p.id)) DESC,
             p.created_at DESC
    LIMIT ? OFFSET ?`)
    .all(...params, pageSize, (page - 1) * pageSize)
  res.json({ code: 0, message: 'ok', data: { list: attachUserFlags(req, rows), total, page, pageSize } })
})

// 3. 帖子详情 + 评论（登录用户自动记录浏览历史）
router.get('/community/posts/:id', authOptional, (req, res) => {
  const row = db.prepare(`${POST_SELECT} WHERE p.id = ?`).get(req.params.id)
  if (!row) return res.status(404).json({ code: 404, message: '动态不存在' })
  const post = attachUserFlags(req, [row])[0]
  if (req.user) {
    db.prepare(`INSERT INTO post_views(user_id,post_id,viewed_at) VALUES(?,?,datetime('now','localtime'))
      ON CONFLICT(user_id,post_id) DO UPDATE SET viewed_at=excluded.viewed_at`).run(req.user.id, post.id)
  }
  res.json({ code: 0, message: 'ok', data: { post, comments: commentsOf(post.id, req.user && req.user.id) } })
})

// 4. 发布动态（需登录 + 已实名；自动分类：标签优先，无标签时按图片识别）
router.post('/community/posts', authRequired, verifiedRequired('涉及宠物安全，发布动态前请先完成实名认证'), (req, res) => {
  const { title, content, image_path, tags } = req.body || {}
  const t = String(title || '').trim()
  if (!t) return res.status(422).json({ code: 422, message: '标题必填' })
  if (t.length > 60) return res.status(422).json({ code: 422, message: '标题不超过 60 字' })
  const img = image_path && String(image_path).startsWith('/uploads/') ? image_path : null
  const tagList = parseTags(tags)
  const tagsStr = tagList.join(',')

  let category = '其他'
  let category_src = 'none'
  const byTag = tagList.length ? classifyByTags(tagsStr) : null
  if (byTag) {
    category = byTag
    category_src = 'tags'
  } else if (img) {
    category = classifyByImage(img)
    category_src = 'ai'
  }

  const info = db.prepare(
    'INSERT INTO posts(author_id,title,content,image_path,tags,category,category_src) VALUES(?,?,?,?,?,?,?)'
  ).run(req.user.id, t, String(content || '').trim(), img, tagsStr, category, category_src)
  const post = db.prepare(`${POST_SELECT} WHERE p.id = ?`).get(info.lastInsertRowid)
  res.json({ code: 0, message: '发布成功', data: post })
})

// 5. 点赞 / 取消点赞（同一用户再次调用即取消）
router.post('/community/posts/:id/like', authRequired, (req, res) => {
  const post = db.prepare('SELECT id, likes FROM posts WHERE id=?').get(req.params.id)
  if (!post) return res.status(404).json({ code: 404, message: '动态不存在' })
  const exist = db.prepare('SELECT 1 AS x FROM post_likes WHERE user_id=? AND post_id=?').get(req.user.id, post.id)
  let likes = post.likes
  if (exist) {
    db.prepare('DELETE FROM post_likes WHERE user_id=? AND post_id=?').run(req.user.id, post.id)
    likes = Math.max(0, likes - 1)
  } else {
    db.prepare('INSERT INTO post_likes(user_id,post_id) VALUES(?,?)').run(req.user.id, post.id)
    likes += 1
  }
  db.prepare('UPDATE posts SET likes=? WHERE id=?').run(likes, post.id)
  res.json({ code: 0, message: 'ok', data: { likes, liked: !exist } })
})

// 5.1 收藏 / 取消收藏帖子
router.post('/community/posts/:id/favorite', authRequired, (req, res) => {
  const post = db.prepare('SELECT id FROM posts WHERE id=?').get(req.params.id)
  if (!post) return res.status(404).json({ code: 404, message: '动态不存在' })
  const exist = db.prepare('SELECT 1 AS x FROM post_favorites WHERE user_id=? AND post_id=?').get(req.user.id, post.id)
  if (exist) db.prepare('DELETE FROM post_favorites WHERE user_id=? AND post_id=?').run(req.user.id, post.id)
  else db.prepare('INSERT INTO post_favorites(user_id,post_id) VALUES(?,?)').run(req.user.id, post.id)
  const favorites = db.prepare('SELECT COUNT(*) AS n FROM post_favorites WHERE post_id=?').get(post.id).n
  res.json({ code: 0, message: exist ? '已取消收藏' : '已收藏', data: { favorited: !exist, favorites } })
})

// 6. 发表评论（需登录 + 已实名）
router.post('/community/posts/:id/comments', authRequired, verifiedRequired('涉及宠物安全，评论前请先完成实名认证'), (req, res) => {
  const text = String((req.body || {}).content || '').trim()
  if (!text) return res.status(422).json({ code: 422, message: '评论内容不能为空' })
  const post = db.prepare('SELECT id FROM posts WHERE id=?').get(req.params.id)
  if (!post) return res.status(404).json({ code: 404, message: '动态不存在' })
  const info = db.prepare('INSERT INTO post_comments(post_id,author_id,content) VALUES(?,?,?)')
    .run(post.id, req.user.id, text)
  const comment = db.prepare(`${COMMENT_SELECT} WHERE c.id=?`).get(info.lastInsertRowid)
  res.json({ code: 0, message: 'ok', data: { comment, comments: commentsOf(post.id, req.user.id) } })
})

// 7. 评论点赞 / 取消点赞（一人一赞，登录即可；点赞会同时取消「不感兴趣」）
router.post('/community/posts/:id/comments/:cid/like', authRequired, (req, res) => {
  const c = db.prepare('SELECT id, post_id, likes FROM post_comments WHERE id=?').get(req.params.cid)
  if (!c || c.post_id !== Number(req.params.id)) return res.status(404).json({ code: 404, message: '评论不存在' })
  const exist = db.prepare('SELECT 1 FROM comment_likes WHERE comment_id=? AND user_id=?').get(c.id, req.user.id)
  let likes = Number(c.likes || 0)
  if (exist) {
    db.prepare('DELETE FROM comment_likes WHERE comment_id=? AND user_id=?').run(c.id, req.user.id)
    likes = Math.max(0, likes - 1)
  } else {
    db.prepare('INSERT OR IGNORE INTO comment_likes(comment_id,user_id) VALUES(?,?)').run(c.id, req.user.id)
    db.prepare('DELETE FROM comment_dislikes WHERE comment_id=? AND user_id=?').run(c.id, req.user.id)
    likes = likes + 1
  }
  db.prepare('UPDATE post_comments SET likes=? WHERE id=?').run(likes, c.id)
  const disliked = !!db.prepare('SELECT 1 FROM comment_dislikes WHERE comment_id=? AND user_id=?').get(c.id, req.user.id)
  res.json({ code: 0, message: 'ok', data: { likes, liked: !exist, disliked } })
})

// 7.1 评论「不感兴趣」/ 取消（一人一次，登录即可；不感兴趣会同时取消点赞）
router.post('/community/posts/:id/comments/:cid/dislike', authRequired, (req, res) => {
  const c = db.prepare('SELECT id, post_id, likes FROM post_comments WHERE id=?').get(req.params.cid)
  if (!c || c.post_id !== Number(req.params.id)) return res.status(404).json({ code: 404, message: '评论不存在' })
  const exist = db.prepare('SELECT 1 FROM comment_dislikes WHERE comment_id=? AND user_id=?').get(c.id, req.user.id)
  let likes = Number(c.likes || 0)
  if (exist) {
    db.prepare('DELETE FROM comment_dislikes WHERE comment_id=? AND user_id=?').run(c.id, req.user.id)
  } else {
    db.prepare('INSERT OR IGNORE INTO comment_dislikes(comment_id,user_id) VALUES(?,?)').run(c.id, req.user.id)
    const hadLike = db.prepare('SELECT 1 FROM comment_likes WHERE comment_id=? AND user_id=?').get(c.id, req.user.id)
    if (hadLike) {
      db.prepare('DELETE FROM comment_likes WHERE comment_id=? AND user_id=?').run(c.id, req.user.id)
      likes = Math.max(0, likes - 1)
      db.prepare('UPDATE post_comments SET likes=? WHERE id=?').run(likes, c.id)
    }
  }
  const liked = !!db.prepare('SELECT 1 FROM comment_likes WHERE comment_id=? AND user_id=?').get(c.id, req.user.id)
  res.json({ code: 0, message: 'ok', data: { likes, liked, disliked: !exist } })
})

// 8. 删除自己的评论（只有作者本人可删）
router.delete('/community/posts/:id/comments/:cid', authRequired, (req, res) => {
  const c = db.prepare('SELECT id, post_id, author_id FROM post_comments WHERE id=?').get(req.params.cid)
  if (!c || c.post_id !== Number(req.params.id)) return res.status(404).json({ code: 404, message: '评论不存在' })
  if (c.author_id !== req.user.id) return res.status(403).json({ code: 403, message: '只能删除自己的评论' })
  db.prepare('DELETE FROM comment_likes WHERE comment_id=?').run(c.id)
  db.prepare('DELETE FROM comment_dislikes WHERE comment_id=?').run(c.id)
  db.prepare('DELETE FROM post_comments WHERE id=?').run(c.id)
  res.json({ code: 0, message: '已删除', data: { comments: commentsOf(c.post_id, req.user.id) } })
})

module.exports = router
module.exports.CATEGORIES = CATEGORIES
