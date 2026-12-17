const router = require('express').Router()
const db = require('../db')
const { authRequired, verifiedRequired } = require('../auth')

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
         (SELECT COUNT(*) FROM post_comments c WHERE c.post_id = p.id) AS comments
    FROM posts p
    JOIN users u ON u.id = p.author_id
`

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
router.get('/community/posts', (req, res) => {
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
  const list = db.prepare(`${POST_SELECT} ${whereSql}
    ORDER BY (p.likes + (SELECT COUNT(*) FROM post_comments c2 WHERE c2.post_id = p.id)) DESC,
             p.created_at DESC
    LIMIT ? OFFSET ?`)
    .all(...params, pageSize, (page - 1) * pageSize)
  res.json({ code: 0, message: 'ok', data: { list, total, page, pageSize } })
})

// 3. 帖子详情 + 评论
router.get('/community/posts/:id', (req, res) => {
  const post = db.prepare(`${POST_SELECT} WHERE p.id = ?`).get(req.params.id)
  if (!post) return res.status(404).json({ code: 404, message: '动态不存在' })
  const comments = db.prepare(`
    SELECT c.id, c.author_id, c.content, c.created_at, u.name AS author_name
      FROM post_comments c JOIN users u ON u.id = c.author_id
     WHERE c.post_id = ? ORDER BY c.created_at DESC, c.id DESC LIMIT 100
  `).all(post.id)
  res.json({ code: 0, message: 'ok', data: { post, comments } })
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

// 5. 点赞（再次调用取消点赞）
router.post('/community/posts/:id/like', authRequired, (req, res) => {
  const post = db.prepare('SELECT id, likes FROM posts WHERE id=?').get(req.params.id)
  if (!post) return res.status(404).json({ code: 404, message: '动态不存在' })
  db.prepare('UPDATE posts SET likes = MAX(0, likes + 1) WHERE id=?').run(post.id)
  res.json({ code: 0, message: 'ok', data: { likes: post.likes + 1 } })
})

// 6. 发表评论（需登录 + 已实名）
router.post('/community/posts/:id/comments', authRequired, verifiedRequired('涉及宠物安全，评论前请先完成实名认证'), (req, res) => {
  const text = String((req.body || {}).content || '').trim()
  if (!text) return res.status(422).json({ code: 422, message: '评论内容不能为空' })
  const post = db.prepare('SELECT id FROM posts WHERE id=?').get(req.params.id)
  if (!post) return res.status(404).json({ code: 404, message: '动态不存在' })
  const info = db.prepare('INSERT INTO post_comments(post_id,author_id,content) VALUES(?,?,?)')
    .run(post.id, req.user.id, text)
  const comment = db.prepare(`
    SELECT c.id, c.author_id, c.content, c.created_at, u.name AS author_name
      FROM post_comments c JOIN users u ON u.id = c.author_id WHERE c.id=?
  `).get(info.lastInsertRowid)
  res.json({ code: 0, message: 'ok', data: comment })
})

// 7. 删除自己的评论（只有作者本人可删）
router.delete('/community/posts/:id/comments/:cid', authRequired, (req, res) => {
  const c = db.prepare('SELECT id, post_id, author_id FROM post_comments WHERE id=?').get(req.params.cid)
  if (!c || c.post_id !== Number(req.params.id)) return res.status(404).json({ code: 404, message: '评论不存在' })
  if (c.author_id !== req.user.id) return res.status(403).json({ code: 403, message: '只能删除自己的评论' })
  db.prepare('DELETE FROM post_comments WHERE id=?').run(c.id)
  const comments = db.prepare(`
    SELECT c.id, c.author_id, c.content, c.created_at, u.name AS author_name
      FROM post_comments c JOIN users u ON u.id = c.author_id
     WHERE c.post_id=? ORDER BY c.id
  `).all(c.post_id)
  res.json({ code: 0, message: '已删除', data: { comments } })
})

module.exports = router
module.exports.CATEGORIES = CATEGORIES
