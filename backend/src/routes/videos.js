const router = require('express').Router()

// 「守护课堂」：宠物急救 / 护理视频搜索
// 服务端代理哔哩哔哩公开搜索接口（带上 buvid cookie 规避风控），结果做 10 分钟内存缓存；
// 若 B 站接口超时或失败，返回空列表 + 搜索直达链接，前端引导用户去哔哩哔哩搜索页。

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
const CACHE_TTL = 10 * 60 * 1000
const COOKIE_TTL = 30 * 60 * 1000

let cookieCache = { value: '', at: 0 }

async function getBiliCookie() {
  if (cookieCache.value && Date.now() - cookieCache.at < COOKIE_TTL) return cookieCache.value
  const r = await fetch('https://api.bilibili.com/x/frontend/finger/spi', {
    headers: { 'User-Agent': UA, Referer: 'https://www.bilibili.com/' },
    signal: AbortSignal.timeout(8000)
  })
  const j = await r.json()
  const d = j.data || {}
  if (!d.b_3) throw new Error('no buvid')
  cookieCache.value = `buvid3=${d.b_3}; buvid4=${d.b_4 || ''}`
  cookieCache.at = Date.now()
  return cookieCache.value
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' }
function stripHtml(s) {
  return String(s || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#?\w+);/g, (m, k) => ENTITIES[k] || m)
    .replace(/\s+/g, ' ')
    .trim()
}

function normDuration(v) {
  if (typeof v === 'string') return v
  const sec = parseInt(v) || 0
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
}

// 常见急救 / 护理场景（前端快捷标签也使用这一份）
const TOPICS = [
  { label: '猫呕吐 / 腹泻', kw: '猫咪 呕吐 拉稀 怎么办' },
  { label: '狗狗感冒发烧', kw: '狗狗 感冒 发烧 症状 处理' },
  { label: '外伤出血止血', kw: '宠物 外伤 出血 止血 包扎' },
  { label: '误食 / 中毒', kw: '狗狗 误食 中毒 急救' },
  { label: '中暑急救', kw: '宠物 中暑 急救' },
  { label: '骨折 / 摔伤', kw: '猫 摔伤 骨折 应急处理' },
  { label: '兔子胀气 / 拉稀', kw: '兔子 胀气 拉稀 怎么办' },
  { label: '守宫缺钙', kw: '守宫 缺钙 补钙' },
  { label: '幼猫幼犬护理', kw: '幼猫 幼犬 护理 注意事项' },
  { label: '喂药技巧', kw: '猫咪 喂药 技巧' }
]

router.get('/topics', (req, res) => {
  res.json({ code: 0, message: 'ok', data: { list: TOPICS } })
})

const cache = new Map()
function cacheGet(key) {
  const c = cache.get(key)
  if (c && Date.now() - c.at < CACHE_TTL) return c.data
  return null
}

router.get('/search', async (req, res) => {
  const keyword = String(req.query.keyword || '').trim().replace(/\s+/g, ' ').slice(0, 40)
  const page = Math.max(1, parseInt(req.query.page) || 1)
  const pageSize = 12
  if (!keyword) return res.status(422).json({ code: 422, message: '请输入想了解的症状或关键词' })

  const searchUrl = 'https://search.bilibili.com/all?keyword=' + encodeURIComponent(keyword)
  const cacheKey = keyword + '|' + page
  const hit = cacheGet(cacheKey)
  if (hit) return res.json({ code: 0, message: 'ok', data: hit })

  try {
    const cookie = await getBiliCookie()
    const api = 'https://api.bilibili.com/x/web-interface/search/type?search_type=video&order=totalrank'
      + '&keyword=' + encodeURIComponent(keyword) + '&page=' + page
    const r = await fetch(api, {
      headers: { 'User-Agent': UA, Referer: 'https://search.bilibili.com/all?keyword=' + encodeURIComponent(keyword), Cookie: cookie },
      signal: AbortSignal.timeout(8000)
    })
    const j = await r.json()
    if (j.code !== 0) throw new Error('bilibili code ' + j.code)
    const rows = (j.data && j.data.result) || []
    const list = rows.filter((x) => x && x.bvid).map((x) => ({
      bvid: x.bvid,
      title: stripHtml(x.title),
      cover: x.pic ? (String(x.pic).startsWith('//') ? 'https:' + x.pic : String(x.pic)) : '',
      author: x.author || '',
      duration: normDuration(x.duration),
      play: Number(x.play) || 0,
      pubdate: Number(x.pubdate) || 0,
      desc: stripHtml(x.description).slice(0, 80),
      url: 'https://www.bilibili.com/video/' + x.bvid
    }))
    if (!list.length) throw new Error('empty result')
    const data = {
      keyword, page, pageSize,
      total: Number(j.data.numResults) || list.length,
      totalPages: Math.min(Number(j.data.numPages) || 1, 50),
      list, searchUrl, source: 'bilibili'
    }
    cache.set(cacheKey, { at: Date.now(), data })
    res.json({ code: 0, message: 'ok', data })
  } catch (e) {
    res.json({
      code: 0, message: 'ok',
      data: { keyword, page, pageSize, total: 0, totalPages: 0, list: [], searchUrl, source: 'link' }
    })
  }
})

module.exports = router
