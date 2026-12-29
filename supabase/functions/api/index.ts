// ============================================================================
// 毛孩之家 · 社区宠物救助与领养平台 —— Supabase Edge Function: api
// ----------------------------------------------------------------------------
// 与本地 Express 后端（backend/）接口完全对齐的单文件 Deno 版本：
//   · 数据库：Supabase PostgREST（/rest/v1）service 角色访问
//   · 图片：Supabase Storage 公开桶（默认 files/uploads/xxx），
//           /upload 上传后返回可公网访问的绝对地址；
//           读取数据时把历史 /uploads/xxx 相对路径统一转成存储公网地址
//   · 鉴权：应用自己的 HS256 JWT（与本地后端一致的 7 天有效期）
//   · 路由：/health、/animals、/updates、/activities、/community、/users、
//           /applications、/followups、/stats、/org-cert、/rescue-records、
//           /videos、/upload、/auth
//
// 部署（任选其一）：
//   1) Supabase Dashboard → Edge Functions → 选中 api → 粘贴本文件全文 → Deploy
//      （务必保持 Enforce JWT verification / verify_jwt 为关闭状态）
//   2) 安装 Supabase CLI 后：
//        supabase functions deploy api --project-ref <project-ref> --no-verify-jwt
//
// 环境变量（Supabase 托管环境自动注入，无需手填）：
//   SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY（或 SUPABASE_SECRET_KEY）
// 可选：
//   APP_JWT_SECRET   自定义 JWT 签名密钥（不设置则使用文件内默认值）
//   STORAGE_BUCKET   图片存储桶，默认 files
// ============================================================================
import bcrypt from 'npm:bcryptjs@2.4.3'

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') || 'https://xvniexajqbvmywtkqtqo.supabase.co').replace(/\/+$/, '')
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SECRET_KEY') || Deno.env.get('SB_SECRET_KEY') || ''
const JWT_SECRET = Deno.env.get('APP_JWT_SECRET') || 'straypet_dev_secret_change_me'
const STORAGE_BUCKET = Deno.env.get('STORAGE_BUCKET') || 'files'
const PUBLIC_UPLOAD_PREFIX = `${SUPABASE_URL}/storage/v1/object/public/${STORAGE_BUCKET}/uploads/`
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

// ---------------------------------------------------------------------------
// 通用工具
// ---------------------------------------------------------------------------
class HttpError extends Error {
  status: number
  extra?: Record<string, unknown>
  constructor(status: number, message: string, extra?: Record<string, unknown>) {
    super(message)
    this.status = status
    this.extra = extra
  }
}

function ok(data?: unknown, message = 'ok') {
  return data === undefined ? { code: 0, message } : { code: 0, message, data }
}

const pad2 = (n: number) => String(n).padStart(2, '0')
// 统一使用北京时间（与 Supabase 表默认值 now()+08:00、本地 SQLite localtime 一致）
function fmtCn(d: Date): string {
  const t = new Date(d.getTime() + 8 * 3600 * 1000)
  return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())} ${pad2(t.getUTCHours())}:${pad2(t.getUTCMinutes())}:${pad2(t.getUTCSeconds())}`
}
const now = () => fmtCn(new Date())
const today = () => now().slice(0, 10)
const addDays = (n: number) => fmtCn(new Date(Date.now() + n * 86400000)).slice(0, 10)
const cnDate = (offsetDays = 0) => fmtCn(new Date(Date.now() + offsetDays * 86400000)).slice(0, 10)
function parseCnTime(s: unknown): number {
  const str = String(s || '')
  if (!str) return NaN
  const iso = str.includes('T') ? str : str.replace(' ', 'T')
  return new Date(iso.length <= 10 ? iso + 'T00:00:00+08:00' : iso + '+08:00').getTime()
}

// 关键词 → PostgREST 逻辑表达式里的 ilike 值（双引号包裹，避免逗号/括号破坏语法）
function oq(kw: unknown): string {
  return `"*${String(kw ?? '').replace(/["\\]/g, ' ')}*"`
}

// 地图选点坐标（GCJ-02）校验归一化；无效值返回 null
function mapCoord(v: unknown, min: number, max: number): number | null {
  if (v === undefined || v === null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 1e6) / 1e6 : null
}
const mapLat = (v: unknown) => mapCoord(v, -90, 90)
const mapLng = (v: unknown) => mapCoord(v, -180, 180)

// 18 位身份证号校验：格式 + 末位校验码（GB 11643-1999）
function validIdCard(id: string): boolean {
  if (!/^\d{17}[\dXx]$/.test(id)) return false
  const w = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]
  const codes = '10X98765432'
  let sum = 0
  for (let i = 0; i < 17; i++) sum += Number(id[i]) * w[i]
  return codes[sum % 11] === id[17].toUpperCase()
}

// ---------------------------------------------------------------------------
// 图片地址处理
// ---------------------------------------------------------------------------
function uploadUrl(path: unknown): unknown {
  if (typeof path !== 'string' || !path) return path
  if (/^https?:\/\//i.test(path)) return path
  if (path.startsWith('/uploads/')) return PUBLIC_UPLOAD_PREFIX + path.slice('/uploads/'.length)
  return path
}
// 严格校验：只能是本平台上传的图片（兼容相对路径 / 存储公网地址），存为 /uploads/xxx
function ownUploadPath(v: unknown): string | null {
  const s = String(v ?? '')
  if (s.startsWith('/uploads/')) return s
  if (s.startsWith(PUBLIC_UPLOAD_PREFIX)) return '/uploads/' + s.slice(PUBLIC_UPLOAD_PREFIX.length)
  return null
}
// 宽松处理：任意字符串都保留，存储地址转回相对路径
function lenientImage(v: unknown): string | null {
  const s = String(v ?? '').trim()
  if (!s) return null
  return ownUploadPath(s) ?? s
}
const IMG_STRING_KEYS = new Set(['cover_image', 'image_path', 'animal_cover', 'cover', 'avatar'])
// 输出前递归把图片字段统一转为可公网访问的绝对地址
function absUrlDeep(v: any): any {
  if (Array.isArray(v)) return v.map(absUrlDeep)
  if (v && typeof v === 'object') {
    const o: Record<string, any> = {}
    for (const [k, val] of Object.entries(v)) {
      if (IMG_STRING_KEYS.has(k) && typeof val === 'string') o[k] = uploadUrl(val)
      else if (k === 'cover_images' && typeof val === 'string') {
        o[k] = val.split(',').map((s) => s.trim()).filter(Boolean).map((s) => uploadUrl(s)).join(',')
      } else if (k === 'covers' && Array.isArray(val)) o[k] = val.map((s) => uploadUrl(s))
      else o[k] = absUrlDeep(val)
    }
    return o
  }
  return v
}

// ---------------------------------------------------------------------------
// PostgREST 数据访问层
// ---------------------------------------------------------------------------
type Query = Record<string, string | number | boolean | null | undefined>

function restHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    Accept: 'application/json',
    ...extra
  }
}

function restUrl(table: string, query: Query = {}): string {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === '') continue
    qs.append(k, String(v))
  }
  const s = qs.toString()
  return `${SUPABASE_URL}/rest/v1/${table}${s ? '?' + s : ''}`
}

async function restFetch(table: string, query: Query, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(restUrl(table, query), init)
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    console.error(`[db] ${init.method || 'GET'} ${table} -> ${res.status} ${text.slice(0, 400)}`)
    let pgCode = '', pgMessage = ''
    try { const j = JSON.parse(text); pgCode = String(j.code || ''); pgMessage = String(j.message || '') } catch { /* ignore */ }
    throw new HttpError(500, '服务器错误', { pgCode, pgMessage })
  }
  return res
}

async function dbSelect<T = any>(table: string, query: Query = {}): Promise<T[]> {
  const res = await restFetch(table, query, { headers: restHeaders() })
  return (await res.json()) as T[]
}

async function dbCount(table: string, query: Query = {}): Promise<number> {
  const res = await restFetch(table, { ...query, select: '*', limit: 1 }, { headers: restHeaders({ Prefer: 'count=exact' }) })
  const cr = res.headers.get('content-range') || ''
  const total = parseInt(cr.split('/')[1] || '0', 10)
  try { await res.body?.cancel() } catch { /* ignore */ }
  return Number.isFinite(total) ? total : 0
}

async function dbInsert<T = any>(table: string, rows: Record<string, unknown> | Record<string, unknown>[], select = '*'): Promise<T[]> {
  const res = await restFetch(table, { select }, {
    method: 'POST',
    headers: restHeaders({ 'Content-Type': 'application/json', Prefer: 'return=representation' }),
    body: JSON.stringify(rows)
  })
  return (await res.json()) as T[]
}

async function dbUpdate<T = any>(table: string, query: Query, patch: Record<string, unknown>, select = '*'): Promise<T[]> {
  const res = await restFetch(table, { ...query, select }, {
    method: 'PATCH',
    headers: restHeaders({ 'Content-Type': 'application/json', Prefer: 'return=representation' }),
    body: JSON.stringify(patch)
  })
  return (await res.json()) as T[]
}

async function dbDelete(table: string, query: Query): Promise<void> {
  await restFetch(table, query, { method: 'DELETE', headers: restHeaders({ Prefer: 'return=minimal' }) })
}

// 调用数据库 RPC 函数（如 next_pet_no）
async function rpcCall<T = any>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: restHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(args)
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    console.error(`[rpc] ${fn} -> ${res.status} ${text.slice(0, 300)}`)
    throw new HttpError(500, '服务器错误')
  }
  const text = await res.text().catch(() => '')
  return (text ? JSON.parse(text) : null) as T
}

const inList = (ids: Array<number | string>) => `in.(${ids.join(',')})`

async function getUsersByIds(ids: Array<number | null | undefined>): Promise<Map<number, any>> {
  const uniq = [...new Set(ids.filter((x): x is number => x !== null && x !== undefined && !Number.isNaN(Number(x))).map(Number))]
  if (!uniq.length) return new Map()
  const rows = await dbSelect('users', { select: 'id,username,name,phone,role,verified,org_verified,org_name,pet_no', id: inList(uniq) })
  return new Map(rows.map((r) => [Number(r.id), r]))
}
// 公开资料（不含手机号等隐私字段）
async function getPublicUsersByIds(ids: Array<number | null | undefined>): Promise<Map<number, any>> {
  const uniq = [...new Set(ids.filter((x): x is number => x !== null && x !== undefined && !Number.isNaN(Number(x))).map(Number))]
  if (!uniq.length) return new Map()
  const rows = await dbSelect('users', {
    select: 'id,name,avatar,bio,role,verified,org_verified,org_name,pet_no,created_at,disabled', id: inList(uniq)
  })
  const list = rows.map((r) => ({ ...r, verified: !!r.verified, org_verified: !!r.org_verified }))
  return new Map(list.map((r) => [Number(r.id), r]))
}
async function getPublicUser(id: number): Promise<any | null> {
  const rows = await dbSelect('users', {
    select: 'id,name,role,verified,org_verified,org_name,pet_no,followers_public,created_at,disabled', id: `eq.${id}`, limit: 1
  })
  const u = rows[0]
  if (!u || u.disabled) return null
  const { disabled: _disabled, ...pub } = u
  return { ...pub, verified: !!pub.verified, org_verified: !!pub.org_verified }
}
async function getAnimalsByIds(ids: Array<number | null | undefined>): Promise<Map<number, any>> {
  const uniq = [...new Set(ids.filter((x): x is number => x !== null && x !== undefined && !Number.isNaN(Number(x))).map(Number))]
  if (!uniq.length) return new Map()
  const rows = await dbSelect('animals', { select: 'id,name,type,cover_image,topic,status', id: inList(uniq) })
  return new Map(rows.map((r) => [Number(r.id), r]))
}

// ---------------------------------------------------------------------------
// JWT（HS256，Web Crypto 实现，不依赖第三方库）
// ---------------------------------------------------------------------------
const enc = new TextEncoder()
const dec = new TextDecoder()
function b64url(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}
function b64urlDecode(s: string): Uint8Array<ArrayBuffer> {
  const padLen = (4 - (s.length % 4)) % 4
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen))
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
let hmacKeyPromise: Promise<CryptoKey> | null = null
function hmacKey(): Promise<CryptoKey> {
  if (!hmacKeyPromise) {
    hmacKeyPromise = crypto.subtle.importKey('raw', enc.encode(JWT_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
  }
  return hmacKeyPromise
}
async function signToken(user: { id: number; username: string; role: string }): Promise<string> {
  const iat = Math.floor(Date.now() / 1000)
  const header = b64url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const payload = b64url(enc.encode(JSON.stringify({ id: user.id, username: user.username, role: user.role, iat, exp: iat + 7 * 86400 })))
  const data = `${header}.${payload}`
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(), enc.encode(data)))
  return `${data}.${b64url(sig)}`
}
async function verifyToken(token: string): Promise<any> {
  const parts = token.split('.')
  if (parts.length !== 3) throw new Error('bad token')
  const [h, p, s] = parts
  const good = await crypto.subtle.verify('HMAC', await hmacKey(), b64urlDecode(s), enc.encode(`${h}.${p}`))
  if (!good) throw new Error('bad signature')
  const payload = JSON.parse(dec.decode(b64urlDecode(p)))
  if (payload.exp && Number(payload.exp) * 1000 < Date.now()) throw new Error('expired')
  return payload
}

interface AuthUser { id: number; username: string; role: string }

async function requireAuth(req: Request): Promise<AuthUser> {
  const h = req.headers.get('authorization') || ''
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : ''
  if (!token) throw new HttpError(401, '未登录')
  try {
    const p = await verifyToken(token)
    return { id: Number(p.id), username: String(p.username || ''), role: String(p.role || 'user') }
  } catch {
    throw new HttpError(401, '登录已过期，请重新登录')
  }
}
function requireRole(u: AuthUser, ...roles: string[]) {
  if (!roles.includes(u.role)) throw new HttpError(403, '无权限执行该操作')
}
// 可选登录：带了有效 token 就返回用户，没带 / 过期返回 null（公开接口补充「我是否已关注」等个性化信息）
async function optionalAuth(req: Request): Promise<AuthUser | null> {
  const h = req.headers.get('authorization') || ''
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : ''
  if (!token) return null
  try {
    const p = await verifyToken(token)
    return { id: Number(p.id), username: String(p.username || ''), role: String(p.role || 'user') }
  } catch {
    return null
  }
}
async function requireVerified(u: AuthUser, msg = '涉及宠物安全，请先完成实名认证') {
  const rows = await dbSelect('users', { select: 'verified', id: `eq.${u.id}`, limit: 1 })
  if (!rows[0] || !rows[0].verified) throw new HttpError(403, msg, { needVerify: true })
}

// ---------------------------------------------------------------------------
// 业务常量
// ---------------------------------------------------------------------------
const TOPICS = ['stray', 'home', 'exotic', 'other']
// 未从专题入口进入时，按登记内容自动识别所属专题；识别不出来归入「其他」
const TOPIC_EXOTIC_RE = /(守宫|蜥蜴|蜥|变色龙|壁虎|蛇|龟|鳖|蛙|蜘蛛|蝎|蜈蚣|卡皮巴拉|水豚|蜜袋鼯|刺猬|貂|鱼|锦鲤|虾|蟹|鹦鹉|八哥|玄凤|虎皮|文鸟|鸽)/i
const TOPIC_HOME_RE = /(兔|仓鼠|龙猫|豚鼠|荷兰猪|鸟|金丝雀|柯尔鸭|宠物猪|小香猪)/i
const TOPIC_CATDOG_RE = /(猫|狗|犬|喵|汪)/i
function detectTopic(b: Record<string, unknown>): string {
  const given = typeof b.topic === 'string' ? b.topic : ''
  if (TOPICS.includes(given)) return given
  const rawType = String(b.type || '')
  const customType = [['cat', 'dog', 'other'].includes(rawType) ? '' : rawType, b.type_other || ''].join(' ').trim()
  const text = `${b.name || ''} ${customType} ${b.description || ''}`.trim()
  if (b.adoption_type === 'transfer') return 'home'
  if (TOPIC_EXOTIC_RE.test(customType) || (!['cat', 'dog'].includes(rawType) && TOPIC_EXOTIC_RE.test(text))) return 'exotic'
  if (rawType === 'cat' || rawType === 'dog' || TOPIC_CATDOG_RE.test(text)) return 'stray'
  if (TOPIC_HOME_RE.test(text)) return 'home'
  return 'other'
}
const ADOPTION_TYPES = ['stray', 'transfer']
const RESCUE_STATUS = ['接回救助', '隔离观察', '治疗中', '康复中', '待领养', '已领养']
const CATEGORIES = ['猫咪', '狗狗', '兔子', '鸟类', '爬宠', '其他']
const TAG_RULES: Array<{ category: string; words: string[] }> = [
  { category: '猫咪', words: ['猫', '橘猫', '狸花', '英短', '缅因', '布偶', '三花', '奶牛猫', '小奶猫'] },
  { category: '狗狗', words: ['狗', '柴犬', '柯基', '金毛', '泰迪', '边牧', '哈士奇', '萨摩耶', '中华田园犬', '小奶狗'] },
  { category: '兔子', words: ['兔', '垂耳兔', '侏儒兔', '垂耳'] },
  { category: '鸟类', words: ['鸟', '鹦鹉', '玄凤', '虎皮', '鸽子', '画眉', '文鸟'] },
  { category: '爬宠', words: ['蛇', '龟', '蜥蜴', '守宫', '变色龙', '鬃狮', '陆龟', '乌龟'] }
]
const VIDEO_TOPICS = [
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

// ===========================================================================
// 路由处理函数
// ===========================================================================
interface Ctx {
  req: Request
  url: URL
  query: Record<string, string>
  params: Record<string, string>
  body: () => Promise<any>
}

// ------------------------------- 健康检查 / 首页 -------------------------------
function handleRoot() {
  return ok({
    name: '毛孩之家 · 社区宠物救助与领养平台 API',
    version: '2.1.3',
    time: now(),
    storageBucket: STORAGE_BUCKET,
    endpoints: ['/health', '/animals', '/animals/meta/summary', '/applications/mine', '/followups', '/stats/overview',
      '/community/categories', '/community/posts', '/updates', '/activities', '/users/:id/profile', '/users/:id/follow',
      '/users/:id/followers', '/users/:id/following', '/messages/conversations', '/messages/with/:id', '/messages/unread',
      '/org-cert/my', '/rescue-records', '/videos/topics', '/videos/search', '/upload', '/auth/login']
  }, '毛孩之家 API 运行中')
}

// ---------------------------------- 认证 ----------------------------------
// 毛孩号 = 注册年份(4 位) + 全局注册序号(10 位，不足前面补 0)，例如 20260000000001
// 序号 = 该用户是平台第几个注册的（按注册先后递增，删除用户后不复用）
async function nextPetNo(): Promise<string> {
  // 优先用数据库序列（删除用户后序号也不复用，保证序号就是第几个注册的）
  try {
    const v = await rpcCall<string | string[]>('next_pet_no')
    const no = Array.isArray(v) ? v[0] : v
    if (typeof no === 'string' && /^\d{14}$/.test(no)) return no
  } catch { /* 数据库未建序列时退回按现有最大值顺延 */ }
  const rows = await dbSelect('users', { select: 'pet_no', pet_no: 'not.is.null', order: 'pet_no.desc', limit: 1 })
  const last = String(rows[0]?.pet_no || '')
  let seq = 0
  if (/^\d{14}$/.test(last)) seq = parseInt(last.slice(4), 10) || 0
  else seq = await dbCount('users', {})
  // 按北京时间取年份
  const year = new Date(Date.now() + 8 * 3600 * 1000).getUTCFullYear()
  return `${year}${String(seq + 1).padStart(10, '0')}`
}

async function handleRegister(ctx: Ctx) {
  const { username, password, name, phone, role, realName, idCard } = (await ctx.body()) || {}
  if (!username || !password || !name) throw new HttpError(422, '用户名 / 密码 / 姓名必填')
  if (String(password).length < 6) throw new HttpError(422, '密码至少 6 位')
  const ph = String(phone || '').trim()
  if (!ph) throw new HttpError(422, '手机号必填（用于救助联系）')
  if (!/^1[3-9]\d{9}$/.test(ph)) throw new HttpError(422, '手机号格式不正确')
  const r = role === 'volunteer' ? 'volunteer' : 'user'
  const uname = String(username)
  const exist = await dbSelect('users', { select: 'id', username: `eq.${uname}`, limit: 1 })
  if (exist.length) throw new HttpError(409, '用户名已存在')

  const rn = String(realName || '').trim()
  const ic = String(idCard || '').trim()
  const hasIdentity = !!rn && !!ic
  if (hasIdentity) {
    if (rn.length < 2 || rn.length > 30) throw new HttpError(422, '真实姓名长度不正确')
    if (!validIdCard(ic)) throw new HttpError(422, '身份证号格式不正确')
  }
  let verifiedUser: any = null
  if (ic) {
    const dup = await dbSelect('users', { select: 'real_name', id_card: `eq.${ic}`, verified: 'eq.1', order: 'id.asc', limit: 1 })
    verifiedUser = dup[0] || null
  }
  const finalRealName = verifiedUser ? verifiedUser.real_name : (rn || null)
  const verified = hasIdentity ? 1 : 0

  let petNo = await nextPetNo()
  let user: any = null
  for (let attempt = 0; attempt < 5 && !user; attempt++) {
    try {
      const [row] = await dbInsert('users', {
        username: uname,
        password_hash: bcrypt.hashSync(String(password), 10),
        name: String(name),
        role: r,
        phone: ph,
        real_name: finalRealName,
        id_card: ic || null,
        verified,
        verified_at: verified ? now() : null,
        pet_no: petNo
      }, 'id,username,name,role,verified,org_verified,org_name,pet_no')
      user = row
    } catch (e: any) {
      // 并发注册时序号可能撞车：唯一索引冲突则顺延到下一个序号重试
      const pgCode = String(e?.extra?.pgCode || '')
      const pgMessage = String(e?.extra?.pgMessage || '')
      if (pgCode !== '23505' && !/duplicate|unique/i.test(pgMessage)) throw e
      petNo = await nextPetNo()
    }
  }
  if (!user) throw new HttpError(500, '注册人数较多，请稍后重试')
  user.verified = !!user.verified
  user.org_verified = !!user.org_verified
  user.avatar = null
  user.bio = null
  user.cover = null
  const token = await signToken({ id: Number(user.id), username: user.username, role: user.role })
  return ok({ token, user }, verifiedUser ? '该身份已实名，已自动同步，无需重复认证' : 'ok')
}

async function handleLogin(ctx: Ctx) {
  const { username, password } = (await ctx.body()) || {}
  const rows = await dbSelect('users', { username: `eq.${String(username || '')}`, limit: 1 })
  const u = rows[0]
  if (!u || !bcrypt.compareSync(String(password || ''), u.password_hash)) throw new HttpError(401, '用户不存在或密码错误')
  if (u.disabled) throw new HttpError(403, '账号已被禁用')
  const pub = {
    id: u.id, username: u.username, name: u.name, role: u.role,
    verified: !!u.verified, org_verified: !!u.org_verified, org_name: u.org_name || null,
    avatar: u.avatar || null, bio: u.bio || null, cover: u.cover || null,
    pet_no: u.pet_no || null,
    followers_public: u.followers_public !== 0
  }
  const token = await signToken({ id: Number(u.id), username: u.username, role: u.role })
  return ok({ token, user: pub })
}

async function handleMe(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const rows = await dbSelect('users', {
    select: 'id,username,name,avatar,bio,cover,followers_public,role,phone,verified,verified_at,org_verified,org_name,pet_no', id: `eq.${u.id}`, limit: 1
  })
  if (!rows[0]) throw new HttpError(401, '用户不存在')
  const row = rows[0]
  row.verified = !!row.verified
  row.org_verified = !!row.org_verified
  row.followers_public = row.followers_public !== 0
  return ok(row)
}

async function handleVerify(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const { realName, idCard } = (await ctx.body()) || {}
  const rn = String(realName || '').trim()
  const ic = String(idCard || '').trim()
  if (!rn) throw new HttpError(422, '请填写真实姓名')
  if (rn.length < 2 || rn.length > 30) throw new HttpError(422, '真实姓名长度不正确')
  if (!validIdCard(ic)) throw new HttpError(422, '身份证号格式不正确')

  const me = (await dbSelect('users', { select: 'id,verified', id: `eq.${u.id}`, limit: 1 }))[0]
  if (!me) throw new HttpError(401, '用户不存在')
  if (me.verified) throw new HttpError(409, '你已完成实名认证')

  const dup = (await dbSelect('users', { select: 'real_name', id_card: `eq.${ic}`, verified: 'eq.1', id: `neq.${u.id}`, limit: 1 }))[0]
  const ts = now()
  if (dup) {
    await dbUpdate('users', { id: `eq.${u.id}` }, { real_name: dup.real_name, id_card: ic, verified: 1, verified_at: ts }, 'id')
    return ok({ verified: true, reused: true }, '该身份已完成实名认证，已自动同步，无需重复认证')
  }
  await dbUpdate('users', { id: `eq.${u.id}` }, { real_name: rn, id_card: ic, verified: 1, verified_at: ts }, 'id')
  return ok({ verified: true }, '实名认证通过')
}

// ---------------------------------- 动物档案 ----------------------------------
async function handleAnimalList(ctx: Ctx) {
  const q = ctx.query
  const p = Math.max(1, parseInt(q.page) || 1)
  const ps = Math.max(1, Math.min(parseInt(q.pageSize) || 10, 50))
  const where: Query = {}
  if (q.status === 'all') { /* 管理端查看全部（含已结案） */ }
  else if (q.status) where.status = `eq.${q.status}`
  else where.status = 'neq.closed'
  // 「其他」筛选包含所有自定义异宠类型（type 字段存的是用户填写的具体类型）
  if (q.type === 'other') where.type = 'not.in.(cat,dog)'
  else if (q.type) where.type = `eq.${q.type}`
  if (q.topic && TOPICS.includes(q.topic)) where.topic = `eq.${q.topic}`
  if (q.adoption_type && ADOPTION_TYPES.includes(q.adoption_type)) where.adoption_type = `eq.${q.adoption_type}`
  if (q.keyword) {
    const v = oq(q.keyword)
    where.or = `(name.ilike.${v},description.ilike.${v},found_location.ilike.${v})`
  }
  const total = await dbCount('animals', where)
  const list = await dbSelect('animals', {
    ...where,
    select: 'id,name,type,status,found_location,latitude,longitude,found_at,description,health_note,vaccinated,neutered,cover_image,topic,adoption_type,transfer_contact',
    order: 'id.desc', limit: ps, offset: (p - 1) * ps
  })
  if (list.length) {
    const apps = await dbSelect('adoption_applications', {
      select: 'animal_id', animal_id: inList(list.map((a) => a.id)), status: 'eq.pending'
    })
    const cnt = new Map<number, number>()
    for (const a of apps) cnt.set(Number(a.animal_id), (cnt.get(Number(a.animal_id)) || 0) + 1)
    for (const a of list) a.pending_count = cnt.get(Number(a.id)) || 0
  }
  return ok({ list, total, page: p, pageSize: ps })
}

async function handleAnimalSummary() {
  const rows = await dbSelect('animals', { select: 'topic,adoption_type', status: 'neq.closed' })
  const topics: Record<string, number> = Object.fromEntries(TOPICS.map((t) => [t, 0]))
  const adoption: Record<string, number> = Object.fromEntries(ADOPTION_TYPES.map((t) => [t, 0]))
  for (const r of rows) {
    topics[r.topic] = (topics[r.topic] || 0) + 1
    adoption[r.adoption_type] = (adoption[r.adoption_type] || 0) + 1
  }
  // 热门封面：按「浏览量 + 领养申请数」综合热度，取前 5 张有封面的毛孩图片（守护驿站「全部」卡片轮播用）
  let hotCovers: string[] = []
  try {
    const covers = await dbSelect('animals', {
      select: 'id,cover_image,views', cover_image: 'not.is.null', status: 'neq.closed', limit: 50
    })
    const withImg = covers.filter((c: any) => c.cover_image)
    if (withImg.length) {
      const apps = await dbSelect('adoption_applications', {
        select: 'animal_id', animal_id: inList(withImg.map((c: any) => c.id))
      })
      const cnt = new Map<number, number>()
      for (const a of apps) cnt.set(Number(a.animal_id), (cnt.get(Number(a.animal_id)) || 0) + 1)
      hotCovers = withImg
        .map((c: any) => ({
          url: String(c.cover_image),
          id: Number(c.id),
          score: Number(c.views || 0) * 2 + (cnt.get(Number(c.id)) || 0) * 8
        }))
        .sort((a: any, b: any) => b.score - a.score || a.id - b.id)
        .slice(0, 5)
        .map((x: any) => x.url)
    }
  } catch (e) {
    console.warn('[animals] 热门封面计算失败，忽略:', (e as Error)?.message)
  }
  return ok({ topics, adoption, hotCovers })
}

async function handleAnimalDetail(ctx: Ctx) {
  const id = parseInt(ctx.params.id)
  const a = (await dbSelect('animals', { id: `eq.${id}`, limit: 1 }))[0]
  if (!a) throw new HttpError(404, '动物不存在')
  // 浏览量 +1：用于「全部」卡片的热门封面排序（失败不影响详情返回）
  dbUpdate('animals', { id: `eq.${id}` }, { views: Number((a as any).views || 0) + 1 }, 'id').catch(() => {})
  const records = await dbSelect('rescue_records', {
    select: 'id,action,description,image_path,created_at,rescuer_id', animal_id: `eq.${id}`, order: 'created_at.desc'
  })
  const umap = await getUsersByIds(records.map((r) => r.rescuer_id))
  const timeline = records.map((r) => ({
    id: r.id, action: r.action, description: r.description, image_path: r.image_path,
    created_at: r.created_at, rescuer: umap.get(Number(r.rescuer_id))?.name ?? null
  }))
  const pendingCount = await dbCount('adoption_applications', { animal_id: `eq.${id}`, status: 'eq.pending' })
  const last = (await dbSelect('followups', {
    select: 'due_date,done_date,result', animal_id: `eq.${id}`, order: 'id.desc', limit: 1
  }))[0]
  const data: Record<string, unknown> = { ...a, timeline, pendingCount }
  if (last) data.lastFollowup = last
  return ok(data)
}

async function handleAnimalCreate(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  requireRole(u, 'admin')
  const b = (await ctx.body()) || {}
  const { name, type, status, found_location, latitude: lat, longitude: lng, found_at, description, health_note, vaccinated, neutered, cover_image,
    topic, adoption_type, transfer_contact } = b
  if (!name || !type) throw new HttpError(422, '名称和类型必填')
  const tp = detectTopic(b)
  const at = ADOPTION_TYPES.includes(adoption_type) ? adoption_type : 'stray'
  const [row] = await dbInsert('animals', {
    name: String(name), type: String(type), status: status || 'observed',
    found_location: found_location || null, latitude: mapLat(lat), longitude: mapLng(lng), found_at: found_at || null,
    description: description || null, health_note: health_note || null,
    vaccinated: vaccinated ? 1 : 0, neutered: neutered ? 1 : 0,
    cover_image: lenientImage(cover_image), created_by: u.id,
    topic: tp, adoption_type: at,
    transfer_contact: at === 'transfer' ? (String(transfer_contact || '').trim().slice(0, 80) || null) : null
  })
  return ok(row)
}

async function handleAnimalUpdate(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  requireRole(u, 'admin')
  const id = parseInt(ctx.params.id)
  const a = (await dbSelect('animals', { id: `eq.${id}`, limit: 1 }))[0]
  if (!a) throw new HttpError(404, '动物不存在')
  const b = (await ctx.body()) || {}
  const tp = TOPICS.includes(b.topic) ? b.topic : a.topic
  const at = ADOPTION_TYPES.includes(b.adoption_type) ? b.adoption_type : a.adoption_type
  const contact = at === 'transfer'
    ? (b.transfer_contact !== undefined ? (String(b.transfer_contact || '').trim().slice(0, 80) || null) : a.transfer_contact)
    : null
  const [row] = await dbUpdate('animals', { id: `eq.${id}` }, {
    name: b.name ?? a.name,
    type: b.type ?? a.type,
    status: b.status ?? a.status,
    found_location: b.found_location ?? a.found_location,
    latitude: b.latitude !== undefined ? mapLat(b.latitude) : a.latitude,
    longitude: b.longitude !== undefined ? mapLng(b.longitude) : a.longitude,
    found_at: b.found_at ?? a.found_at,
    description: b.description ?? a.description,
    health_note: b.health_note ?? a.health_note,
    vaccinated: (b.vaccinated ?? a.vaccinated) ? 1 : 0,
    neutered: (b.neutered ?? a.neutered) ? 1 : 0,
    cover_image: b.cover_image !== undefined ? lenientImage(b.cover_image ?? a.cover_image) : a.cover_image,
    topic: tp, adoption_type: at, transfer_contact: contact,
    updated_at: now()
  })
  return ok(row)
}

async function handleAnimalDelete(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  requireRole(u, 'admin')
  const id = parseInt(ctx.params.id)
  const apps = await dbCount('adoption_applications', { animal_id: `eq.${id}` })
  const fu = await dbCount('followups', { animal_id: `eq.${id}` })
  if (apps || fu) throw new HttpError(409, '该动物存在申请或回访记录，无法删除')
  await dbDelete('rescue_records', { animal_id: `eq.${id}` })
  await dbDelete('animals', { id: `eq.${id}` })
  return ok()
}

// ---------------------------------- 领养申请 ----------------------------------
async function handleApplicationCreate(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const id = parseInt(ctx.params.id)
  const a = (await dbSelect('animals', { id: `eq.${id}`, limit: 1 }))[0]
  if (!a) throw new HttpError(404, '动物不存在')
  if (a.status !== 'available') throw new HttpError(409, '该动物当前不可申请领养')
  const inflight = await dbCount('adoption_applications', {
    animal_id: `eq.${id}`, applicant_id: `eq.${u.id}`, status: 'in.(pending,approved)'
  })
  if (inflight) throw new HttpError(409, '你已提交过申请，请勿重复提交')
  const { reason, contact } = (await ctx.body()) || {}
  if (!reason || !String(reason).trim()) throw new HttpError(422, '请填写申请理由')
  if (!contact || !String(contact).trim()) throw new HttpError(422, '请填写联系方式')
  const [row] = await dbInsert('adoption_applications', {
    animal_id: id, applicant_id: u.id, reason: String(reason).trim(), contact: String(contact).trim()
  })
  return ok(row)
}

async function handleMyApplications(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const q = ctx.query
  const p = Math.max(1, parseInt(q.page) || 1)
  const ps = Math.max(1, Math.min(parseInt(q.pageSize) || 10, 50))
  const where: Query = { applicant_id: `eq.${u.id}` }
  if (q.status) where.status = `eq.${q.status}`
  const total = await dbCount('adoption_applications', where)
  const rows = await dbSelect('adoption_applications', { ...where, order: 'created_at.desc', limit: ps, offset: (p - 1) * ps })
  const amap = await getAnimalsByIds(rows.map((r) => r.animal_id))
  const list = rows.map((ap) => {
    const a = amap.get(Number(ap.animal_id))
    return { ...ap, animal_name: a?.name ?? null, type: a?.type ?? null, cover_image: a?.cover_image ?? null }
  })
  return ok({ list, total, page: p, pageSize: ps })
}

async function handleApplicationList(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  requireRole(u, 'admin')
  const q = ctx.query
  const p = Math.max(1, parseInt(q.page) || 1)
  const ps = Math.max(1, Math.min(parseInt(q.pageSize) || 10, 50))
  const where: Query = {}
  if (q.status) where.status = `eq.${q.status}`
  if (q.keyword) {
    const v = oq(q.keyword)
    const aRows = await dbSelect('animals', { select: 'id', or: `(name.ilike.${v})` })
    const uRows = await dbSelect('users', { select: 'id', or: `(name.ilike.${v})` })
    if (!aRows.length && !uRows.length) return ok({ list: [], total: 0, page: p, pageSize: ps })
    const ors: string[] = []
    if (aRows.length) ors.push(`animal_id.in.(${aRows.map((r) => r.id).join(',')})`)
    if (uRows.length) ors.push(`applicant_id.in.(${uRows.map((r) => r.id).join(',')})`)
    where.or = `(${ors.join(',')})`
  }
  const total = await dbCount('adoption_applications', where)
  const rows = await dbSelect('adoption_applications', { ...where, order: 'created_at.desc', limit: ps, offset: (p - 1) * ps })
  const amap = await getAnimalsByIds(rows.map((r) => r.animal_id))
  const umap = await getUsersByIds(rows.map((r) => r.applicant_id))
  const list = rows.map((ap) => {
    const a = amap.get(Number(ap.animal_id))
    const us = umap.get(Number(ap.applicant_id))
    return {
      ...ap,
      animal_name: a?.name ?? null, type: a?.type ?? null, cover_image: a?.cover_image ?? null,
      applicant_name: us?.name ?? null, applicant_phone: us?.phone ?? null
    }
  })
  return ok({ list, total, page: p, pageSize: ps })
}

async function handleApplicationReview(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  requireRole(u, 'admin')
  const id = parseInt(ctx.params.id)
  const ap = (await dbSelect('adoption_applications', { id: `eq.${id}`, limit: 1 }))[0]
  if (!ap) throw new HttpError(404, '申请不存在')
  if (ap.status !== 'pending') throw new HttpError(409, '该申请已被处理')
  const { action, reject_reason } = (await ctx.body()) || {}
  const ts = now()
  if (action === 'approve') {
    await dbUpdate('adoption_applications', { animal_id: `eq.${ap.animal_id}`, id: `neq.${id}`, status: 'eq.pending' },
      { status: 'rejected', reject_reason: '该动物已被领养', reviewer_id: u.id, reviewed_at: ts }, 'id')
    await dbUpdate('adoption_applications', { id: `eq.${id}` }, { status: 'approved', reviewer_id: u.id, reviewed_at: ts }, 'id')
    await dbUpdate('animals', { id: `eq.${ap.animal_id}` }, { status: 'adopted', updated_at: ts }, 'id')
    await dbInsert('followups', { animal_id: ap.animal_id, application_id: id, due_date: addDays(30) })
  } else if (action === 'reject') {
    await dbUpdate('adoption_applications', { id: `eq.${id}` }, {
      status: 'rejected', reject_reason: reject_reason || '不符合领养条件', reviewer_id: u.id, reviewed_at: ts
    }, 'id')
  } else {
    throw new HttpError(422, '操作类型错误')
  }
  return ok()
}

async function handleApplicationCancel(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const id = parseInt(ctx.params.id)
  const ap = (await dbSelect('adoption_applications', { id: `eq.${id}`, limit: 1 }))[0]
  if (!ap) throw new HttpError(404, '申请不存在')
  if (Number(ap.applicant_id) !== u.id) throw new HttpError(403, '只能取消自己的申请')
  if (ap.status !== 'pending') throw new HttpError(409, '只能取消待审核的申请')
  await dbUpdate('adoption_applications', { id: `eq.${id}` }, { status: 'cancelled' }, 'id')
  return ok()
}

// ---------------------------------- 回访 ----------------------------------
async function handleFollowupList(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  requireRole(u, 'volunteer', 'admin')
  const q = ctx.query
  const p = Math.max(1, parseInt(q.page) || 1)
  const ps = Math.max(1, Math.min(parseInt(q.pageSize) || 10, 50))
  const where: Query = {}
  if (u.role === 'volunteer') where.or = `(followup_by.is.null,followup_by.eq.${u.id})`
  if (q.due) {
    where.done_date = 'is.null'
    where.due_date = `lte.${today()}`
  }
  const total = await dbCount('followups', where)
  const rows = await dbSelect('followups', { ...where, order: 'due_date.asc', limit: ps, offset: (p - 1) * ps })
  const amap = await getAnimalsByIds(rows.map((f) => f.animal_id))
  const appIds = rows.map((f) => f.application_id).filter((x) => x !== null && x !== undefined)
  const apps = appIds.length
    ? await dbSelect('adoption_applications', { select: 'id,applicant_id', id: inList([...new Set(appIds)]) })
    : []
  const appMap = new Map(apps.map((a) => [Number(a.id), a]))
  const umap = await getUsersByIds(apps.map((a) => a.applicant_id))
  const list = rows.map((f) => {
    const a = amap.get(Number(f.animal_id))
    const ap = f.application_id ? appMap.get(Number(f.application_id)) : null
    return {
      ...f, animal_name: a?.name ?? null, aid: a?.id ?? f.animal_id, type: a?.type ?? null,
      adopter: ap ? (umap.get(Number(ap.applicant_id))?.name ?? null) : null
    }
  })
  return ok({ list, total, page: p, pageSize: ps })
}

async function handleFollowupUpdate(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  requireRole(u, 'volunteer', 'admin')
  const id = parseInt(ctx.params.id)
  const f = (await dbSelect('followups', { id: `eq.${id}`, limit: 1 }))[0]
  if (!f) throw new HttpError(404, '回访不存在')
  if (u.role === 'volunteer' && f.followup_by != null && Number(f.followup_by) !== u.id) {
    throw new HttpError(403, '无权限处理该回访')
  }
  const { result, note } = (await ctx.body()) || {}
  if (!result) throw new HttpError(422, '回访结果必填')
  await dbUpdate('followups', { id: `eq.${id}` }, {
    result: String(result), note: note || null, done_date: now(), followup_by: f.followup_by ?? u.id
  }, 'id')
  if (result === 'follow') {
    await dbInsert('followups', {
      animal_id: f.animal_id, application_id: f.application_id, followup_by: u.id, due_date: addDays(14)
    })
  }
  return ok()
}

// ---------------------------------- 统计 ----------------------------------
async function handleStatsOverview(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  requireRole(u, 'admin')
  const animals = await dbSelect('animals', { select: 'status,type' })
  const byStatus: Record<string, number> = {}
  const byType: Record<string, number> = {}
  for (const a of animals) {
    byStatus[a.status] = (byStatus[a.status] || 0) + 1
    byType[a.type] = (byType[a.type] || 0) + 1
  }
  const total = animals.length
  const adopted = byStatus.adopted || 0
  const pendingApplications = await dbCount('adoption_applications', { status: 'eq.pending' })
  const dueFollowups = await dbCount('followups', { done_date: 'is.null', due_date: `lte.${today()}` })
  return ok({
    totalAnimals: total, byStatus, byType,
    adoptionRate: total ? Math.round(adopted / total * 100) : 0,
    pendingApplications, dueFollowups
  })
}

async function handleStatsTrend(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  requireRole(u, 'admin')
  const days = Math.max(1, Math.min(parseInt(ctx.query.days) || 30, 90))
  const start = cnDate(-days)
  const rescues = await dbSelect('rescue_records', { select: 'created_at', created_at: `gte.${start}` })
  const adoptions = await dbSelect('adoption_applications', {
    select: 'reviewed_at', status: 'eq.approved', reviewed_at: `gte.${start}`
  })
  const map: Record<string, { date: string; rescues: number; adoptions: number }> = {}
  for (let i = days - 1; i >= 0; i--) {
    const dt = cnDate(-i)
    map[dt] = { date: dt, rescues: 0, adoptions: 0 }
  }
  for (const r of rescues) {
    const d = String(r.created_at || '').slice(0, 10)
    if (map[d]) map[d].rescues += 1
  }
  for (const r of adoptions) {
    const d = String(r.reviewed_at || '').slice(0, 10)
    if (map[d]) map[d].adoptions += 1
  }
  return ok(Object.values(map))
}

// ---------------------------------- 社区动态 ----------------------------------
function classifyByTags(tagsStr: string): string | null {
  for (const tag of tagsStr.split(',').map((t) => t.trim()).filter(Boolean)) {
    for (const rule of TAG_RULES) {
      if (rule.words.some((w) => tag.includes(w))) return rule.category
    }
  }
  return null
}
function classifyByImage(imageName: string): string {
  let h = 2166136261
  for (let i = 0; i < imageName.length; i++) {
    h ^= imageName.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  const pool = ['猫咪', '猫咪', '狗狗', '狗狗', '兔子', '鸟类', '爬宠']
  return pool[h % pool.length]
}
function parseTags(input: unknown): string[] {
  return String(input || '')
    .split(/[#\s,，]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 8)
}
// 评论热度：点赞数 + 时间衰减（与本地后端同一公式）
function hotScore(c: { likes?: unknown; created_at?: unknown }): number {
  const t = parseCnTime(c.created_at)
  const ageHours = Math.max(0, (Date.now() - (isNaN(t) ? 0 : t)) / 3600000)
  return (Number(c.likes || 0) * 6 + 2) / Math.pow(ageHours + 2, 1.2)
}
async function commentsOf(postId: number, meId: number | null = null) {
  const rows = await dbSelect('post_comments', {
    select: 'id,author_id,content,likes,created_at', post_id: `eq.${postId}`, order: 'created_at.desc,id.desc', limit: 100
  })
  const umap = await getUsersByIds(rows.map((c) => c.author_id))
  let likedSet = new Set<number>()
  let dislikedSet = new Set<number>()
  if (meId && rows.length) {
    const ids = inList(rows.map((c) => c.id))
    const [mine, dislikeRows] = await Promise.all([
      dbSelect('comment_likes', { select: 'comment_id', user_id: `eq.${meId}`, comment_id: ids }),
      dbSelect('comment_dislikes', { select: 'comment_id', user_id: `eq.${meId}`, comment_id: ids })
    ])
    likedSet = new Set(mine.map((r: any) => Number(r.comment_id)))
    dislikedSet = new Set(dislikeRows.map((r: any) => Number(r.comment_id)))
  }
  const list = rows.map((c) => ({
    ...c,
    author_name: umap.get(Number(c.author_id))?.name ?? null,
    liked: likedSet.has(Number(c.id)),
    disliked: dislikedSet.has(Number(c.id))
  }))
  return list.sort((a, b) => hotScore(b) - hotScore(a) || Number(b.id) - Number(a.id))
}

async function handleCommunityCategories() {
  const posts = await dbSelect('posts', { select: 'id,category,likes,image_path' })
  const comments = await dbSelect('post_comments', { select: 'post_id' })
  const cc = new Map<number, number>()
  for (const c of comments) cc.set(Number(c.post_id), (cc.get(Number(c.post_id)) || 0) + 1)
  const agg: Record<string, { posts: number; likes: number; comments: number; cover: string | null; score: number; coverId: number }> = {}
  for (const p of posts) {
    const m = agg[p.category] || (agg[p.category] = { posts: 0, likes: 0, comments: 0, cover: null, score: -1, coverId: -1 })
    const n = cc.get(Number(p.id)) || 0
    m.posts += 1
    m.likes += Number(p.likes || 0)
    m.comments += n
    if (p.image_path) {
      const score = Number(p.likes || 0) + n
      if (score > m.score || (score === m.score && Number(p.id) > m.coverId)) {
        m.cover = p.image_path; m.score = score; m.coverId = Number(p.id)
      }
    }
  }
  const list = CATEGORIES.map((cat) => {
    const r = agg[cat]
    const postsN = r ? r.posts : 0
    const likes = r ? r.likes : 0
    const cmts = r ? r.comments : 0
    return { category: cat, posts: postsN, likes, comments: cmts, heat: likes + cmts, cover: r && r.cover ? r.cover : null }
  }).filter((c) => c.posts > 0 || c.category === '其他')
  list.sort((a, b) => (b.cover ? 1 : 0) - (a.cover ? 1 : 0) || b.heat - a.heat)
  return ok({ list })
}

// 作者粉丝数（受「关注者对外开放」隐私开关约束；关闭公开时返回 null）
async function getAuthorFollowerCounts(ids: Array<number | null | undefined>): Promise<Map<number, number | null>> {
  const uniq = [...new Set(ids.filter((x): x is number => x !== null && x !== undefined && !Number.isNaN(Number(x))).map(Number))]
  const map = new Map<number, number | null>()
  if (!uniq.length) return map
  const [rows, users] = await Promise.all([
    dbSelect('follows', { select: 'following_id', following_id: inList(uniq) }),
    dbSelect('users', { select: 'id,followers_public', id: inList(uniq) })
  ])
  const publicSet = new Set(users.filter((u) => u.followers_public !== 0).map((u) => Number(u.id)))
  const counts = new Map<number, number>()
  for (const r of rows) {
    const fid = Number(r.following_id)
    counts.set(fid, (counts.get(fid) || 0) + 1)
  }
  for (const id of uniq) map.set(id, publicSet.has(id) ? (counts.get(id) || 0) : null)
  return map
}

// 给帖子附加收藏数、当前用户是否已收藏 / 已点赞
async function attachPostInteractions<T extends { id: number }>(list: T[], meId: number | null): Promise<any[]> {
  const ids = list.map((p) => Number(p.id))
  if (!ids.length) return list as any[]
  const [favRows, meFavs, meLikes] = await Promise.all([
    dbSelect('post_favorites', { select: 'post_id', post_id: inList(ids) }),
    meId ? dbSelect('post_favorites', { select: 'post_id', user_id: `eq.${meId}`, post_id: inList(ids) }) : Promise.resolve([]),
    meId ? dbSelect('post_likes', { select: 'post_id', user_id: `eq.${meId}`, post_id: inList(ids) }) : Promise.resolve([])
  ])
  const fc = new Map<number, number>()
  for (const r of favRows) fc.set(Number(r.post_id), (fc.get(Number(r.post_id)) || 0) + 1)
  const favSet = new Set(meFavs.map((r: any) => Number(r.post_id)))
  const likeSet = new Set(meLikes.map((r: any) => Number(r.post_id)))
  return list.map((p) => ({
    ...p,
    favorites: fc.get(Number(p.id)) || 0,
    favorited: favSet.has(Number(p.id)),
    liked: likeSet.has(Number(p.id))
  }))
}

async function handleCommunityPosts(ctx: Ctx) {
  const q = ctx.query
  const p = Math.max(1, parseInt(q.page) || 1)
  const ps = Math.min(50, Math.max(1, parseInt(q.pageSize) || 10))
  const where: Query = {}
  if (q.category && q.category !== '全部') where.category = `eq.${q.category}`
  if (q.tag) where.tags = `ilike.*${String(q.tag).replace(/\*/g, ' ')}*`
  if (q.kw) where.or = `(title.ilike.${oq(q.kw)},content.ilike.${oq(q.kw)})`
  const rows = await dbSelect('posts', { ...where, order: 'created_at.desc,id.desc' })
  const ids = rows.map((r) => r.id)
  const cRows = ids.length ? await dbSelect('post_comments', { select: 'post_id', post_id: inList(ids) }) : []
  const cc = new Map<number, number>()
  for (const c of cRows) cc.set(Number(c.post_id), (cc.get(Number(c.post_id)) || 0) + 1)
  const umap = await getUsersByIds(rows.map((r) => r.author_id))
  const fans = await getAuthorFollowerCounts(rows.map((r) => r.author_id))
  const all = rows.map((r) => ({
    ...r,
    author_name: umap.get(Number(r.author_id))?.name ?? null,
    author_followers: fans.get(Number(r.author_id)) ?? null,
    comments: cc.get(Number(r.id)) || 0,
    _heat: Number(r.likes || 0) + (cc.get(Number(r.id)) || 0)
  }))
  all.sort((a, b) => b._heat - a._heat || String(b.created_at).localeCompare(String(a.created_at)) || Number(b.id) - Number(a.id))
  const total = all.length
  const pageRows = all.slice((p - 1) * ps, p * ps).map(({ _heat, ...rest }) => rest)
  const me = await optionalAuth(ctx.req)
  const list = await attachPostInteractions(pageRows, me?.id ?? null)
  return ok({ list, total, page: p, pageSize: ps })
}

async function handleCommunityPostDetail(ctx: Ctx) {
  const id = parseInt(ctx.params.id)
  const raw = (await dbSelect('posts', { id: `eq.${id}`, limit: 1 }))[0]
  if (!raw) throw new HttpError(404, '动态不存在')
  const umap = await getUsersByIds([raw.author_id])
  const fans = await getAuthorFollowerCounts([raw.author_id])
  const commentsN = await dbCount('post_comments', { post_id: `eq.${id}` })
  let post: any = {
    ...raw,
    author_name: umap.get(Number(raw.author_id))?.name ?? null,
    author_followers: fans.get(Number(raw.author_id)) ?? null,
    comments: commentsN
  }
  const me = await optionalAuth(ctx.req)
  post = (await attachPostInteractions([post], me?.id ?? null))[0]
  // 登录用户浏览帖子详情时记录浏览历史（同一帖子只保留最近一次）
  if (me) {
    const seen = await dbCount('post_views', { user_id: `eq.${me.id}`, post_id: `eq.${id}` })
    if (seen) await dbUpdate('post_views', { user_id: `eq.${me.id}`, post_id: `eq.${id}` }, { viewed_at: now() }, 'user_id,post_id')
    else await dbInsert('post_views', { user_id: me.id, post_id: id, viewed_at: now() })
  }
  const comments = await commentsOf(id, me?.id ?? null)
  return ok({ post, comments })
}

async function handleCommunityPostCreate(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  await requireVerified(u, '涉及宠物安全，发布动态前请先完成实名认证')
  const { title, content, image_path, tags } = (await ctx.body()) || {}
  const t = String(title || '').trim()
  if (!t) throw new HttpError(422, '标题必填')
  if (t.length > 60) throw new HttpError(422, '标题不超过 60 字')
  const img = ownUploadPath(image_path)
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

  const [row] = await dbInsert('posts', {
    author_id: u.id, title: t, content: String(content || '').trim(), image_path: img,
    tags: tagsStr, category, category_src
  })
  const umap = await getUsersByIds([u.id])
  const post = { ...row, author_name: umap.get(u.id)?.name ?? null, comments: 0 }
  return ok(post, '发布成功')
}

async function handleCommunityPostLike(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const id = parseInt(ctx.params.id)
  const post = (await dbSelect('posts', { select: 'id,likes', id: `eq.${id}`, limit: 1 }))[0]
  if (!post) throw new HttpError(404, '动态不存在')
  const exist = await dbCount('post_likes', { user_id: `eq.${u.id}`, post_id: `eq.${id}` })
  let likes = Number(post.likes || 0)
  if (exist) {
    await dbDelete('post_likes', { user_id: `eq.${u.id}`, post_id: `eq.${id}` })
    likes = Math.max(0, likes - 1)
  } else {
    await dbInsert('post_likes', { user_id: u.id, post_id: id, created_at: now() })
    likes = likes + 1
  }
  await dbUpdate('posts', { id: `eq.${id}` }, { likes }, 'id')
  return ok({ likes, liked: !exist })
}

// 收藏 / 取消收藏社区帖子
async function handleCommunityPostFavorite(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const id = parseInt(ctx.params.id)
  const post = (await dbSelect('posts', { select: 'id', id: `eq.${id}`, limit: 1 }))[0]
  if (!post) throw new HttpError(404, '动态不存在')
  const exist = await dbCount('post_favorites', { user_id: `eq.${u.id}`, post_id: `eq.${id}` })
  if (exist) await dbDelete('post_favorites', { user_id: `eq.${u.id}`, post_id: `eq.${id}` })
  else await dbInsert('post_favorites', { user_id: u.id, post_id: id, created_at: now() })
  const favorites = await dbCount('post_favorites', { post_id: `eq.${id}` })
  return ok({ favorited: !exist, favorites })
}

async function handleCommunityCommentCreate(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  await requireVerified(u, '涉及宠物安全，评论前请先完成实名认证')
  const id = parseInt(ctx.params.id)
  const text = String(((await ctx.body()) || {}).content || '').trim()
  if (!text) throw new HttpError(422, '评论内容不能为空')
  const post = (await dbSelect('posts', { select: 'id', id: `eq.${id}`, limit: 1 }))[0]
  if (!post) throw new HttpError(404, '动态不存在')
  const [row] = await dbInsert('post_comments', { post_id: id, author_id: u.id, content: text })
  const umap = await getUsersByIds([u.id])
  const comment = { ...row, author_name: umap.get(u.id)?.name ?? null }
  return ok({ comment, comments: await commentsOf(id, u.id) })
}

async function handleCommunityCommentLike(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const postId = parseInt(ctx.params.id)
  const cid = parseInt(ctx.params.cid)
  const c = (await dbSelect('post_comments', { select: 'id,post_id,likes', id: `eq.${cid}`, limit: 1 }))[0]
  if (!c || Number(c.post_id) !== postId) throw new HttpError(404, '评论不存在')
  const exist = await dbCount('comment_likes', { comment_id: `eq.${cid}`, user_id: `eq.${u.id}` })
  let likes = Number(c.likes || 0)
  if (exist) {
    await dbDelete('comment_likes', { comment_id: `eq.${cid}`, user_id: `eq.${u.id}` })
    likes = Math.max(0, likes - 1)
  } else {
    await dbInsert('comment_likes', { comment_id: cid, user_id: u.id })
    // 点赞与「不感兴趣」互斥：点赞时自动取消不感兴趣
    await dbDelete('comment_dislikes', { comment_id: `eq.${cid}`, user_id: `eq.${u.id}` })
    likes = likes + 1
  }
  await dbUpdate('post_comments', { id: `eq.${cid}` }, { likes }, 'id')
  const disliked = (await dbCount('comment_dislikes', { comment_id: `eq.${cid}`, user_id: `eq.${u.id}` })) > 0
  return ok({ likes, liked: !exist, disliked })
}

// 评论「不感兴趣」/ 取消（点一下切换；不感兴趣会同时取消点赞）
async function handleCommunityCommentDislike(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const postId = parseInt(ctx.params.id)
  const cid = parseInt(ctx.params.cid)
  const c = (await dbSelect('post_comments', { select: 'id,post_id,likes', id: `eq.${cid}`, limit: 1 }))[0]
  if (!c || Number(c.post_id) !== postId) throw new HttpError(404, '评论不存在')
  const exist = (await dbCount('comment_dislikes', { comment_id: `eq.${cid}`, user_id: `eq.${u.id}` })) > 0
  let likes = Number(c.likes || 0)
  if (exist) {
    await dbDelete('comment_dislikes', { comment_id: `eq.${cid}`, user_id: `eq.${u.id}` })
  } else {
    await dbInsert('comment_dislikes', { comment_id: cid, user_id: u.id, created_at: now() })
    const hadLike = (await dbCount('comment_likes', { comment_id: `eq.${cid}`, user_id: `eq.${u.id}` })) > 0
    if (hadLike) {
      await dbDelete('comment_likes', { comment_id: `eq.${cid}`, user_id: `eq.${u.id}` })
      likes = Math.max(0, likes - 1)
      await dbUpdate('post_comments', { id: `eq.${cid}` }, { likes }, 'id')
    }
  }
  const liked = (await dbCount('comment_likes', { comment_id: `eq.${cid}`, user_id: `eq.${u.id}` })) > 0
  return ok({ likes, liked, disliked: !exist })
}

async function handleCommunityCommentDelete(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const postId = parseInt(ctx.params.id)
  const cid = parseInt(ctx.params.cid)
  const c = (await dbSelect('post_comments', { select: 'id,post_id,author_id', id: `eq.${cid}`, limit: 1 }))[0]
  if (!c || Number(c.post_id) !== postId) throw new HttpError(404, '评论不存在')
  if (Number(c.author_id) !== u.id) throw new HttpError(403, '只能删除自己的评论')
  await dbDelete('comment_likes', { comment_id: `eq.${cid}` })
  await dbDelete('comment_dislikes', { comment_id: `eq.${cid}` })
  await dbDelete('post_comments', { id: `eq.${cid}` })
  return ok({ comments: await commentsOf(postId, u.id) }, '已删除')
}

// ---------------------------------- 毛孩日记（updates） ----------------------------------
async function enrichUpdates(rows: any[]) {
  if (!rows.length) return []
  const amap = await getAnimalsByIds(rows.map((r) => r.animal_id))
  const umap = await getUsersByIds(rows.map((r) => r.author_id))
  return rows.map((r) => {
    const a = amap.get(Number(r.animal_id))
    return {
      ...r,
      animal_name: a?.name ?? null,
      animal_type: a?.type ?? null,
      animal_cover: a?.cover_image ?? null,
      author_name: umap.get(Number(r.author_id))?.name ?? null
    }
  })
}

async function handleUpdateList(ctx: Ctx) {
  const q = ctx.query
  const p = Math.max(1, parseInt(q.page) || 1)
  const ps = Math.max(1, Math.min(parseInt(q.pageSize) || 10, 50))
  const where: Query = {}
  if (q.source === 'center' || q.source === 'adopter') where.source = `eq.${q.source}`
  if (q.topic && TOPICS.includes(q.topic)) where.topic = `eq.${q.topic}`
  if (q.animal_id) where.animal_id = `eq.${parseInt(q.animal_id)}`
  const total = await dbCount('updates', where)
  const rows = await dbSelect('updates', { ...where, order: 'created_at.desc,id.desc', limit: ps, offset: (p - 1) * ps })
  const list = await enrichUpdates(rows)
  return ok({ list, total, page: p, pageSize: ps })
}

async function handleUpdateCreate(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  await requireVerified(u, '分享毛孩近况涉及动物信息，请先完成实名认证')
  const b = (await ctx.body()) || {}
  const { animal_id, title, content, image_path, source, topic,
    pet_name, condition_note, rescue_status, health_info } = b
  const t = String(title || '').trim()
  if (!t) throw new HttpError(422, '标题不能为空')
  if (t.length > 60) throw new HttpError(422, '标题最多 60 字')

  const uRow = (await dbSelect('users', { select: 'org_verified', id: `eq.${u.id}`, limit: 1 }))[0]
  const isOrg = !!uRow?.org_verified
  const isStaff = ['volunteer', 'admin'].includes(u.role)
  let src: string
  if (source === 'center' || source === 'adopter') src = source
  else src = (isStaff || isOrg) ? 'center' : 'adopter'
  if (src === 'center' && !isStaff && !isOrg) {
    throw new HttpError(403, '救助中心动态仅认证机构 / 志愿者可发布，可在个人中心申请企业认证')
  }

  let linkedTopic: string | null = null
  const aid = animal_id ? parseInt(animal_id) : null
  if (aid) {
    const a = (await dbSelect('animals', { select: 'id,topic', id: `eq.${aid}`, limit: 1 }))[0]
    if (!a) throw new HttpError(404, '关联的动物不存在')
    linkedTopic = a.topic
  }
  const updTopic = TOPICS.includes(topic) ? topic : (linkedTopic || 'stray')

  let pet: string | null = null, cond: string | null = null, rstatus: string | null = null, health: string | null = null
  if (src === 'center') {
    pet = String(pet_name || '').trim().slice(0, 30) || null
    cond = String(condition_note || '').trim().slice(0, 200) || null
    rstatus = RESCUE_STATUS.includes(rescue_status) ? rescue_status : null
    let h = health_info
    if (typeof h === 'string') { try { h = JSON.parse(h) } catch { h = null } }
    if (h && typeof h === 'object' && !Array.isArray(h)) {
      const pick = (v: unknown) => String(v == null ? '' : v).trim().slice(0, 60)
      health = JSON.stringify({ vaccinated: pick(h.vaccinated), cold: pick(h.cold), overall: pick(h.overall), issues: pick(h.issues) })
    }
  }

  const [row] = await dbInsert('updates', {
    animal_id: aid, author_id: u.id, source: src, title: t, content: String(content || '').trim(),
    image_path: lenientImage(image_path), pet_name: pet, condition_note: cond,
    rescue_status: rstatus, health_info: health, topic: updTopic
  })
  const [item] = await enrichUpdates([row])
  return ok(item, '发布成功')
}

async function handleUpdateLike(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const id = parseInt(ctx.params.id)
  const row = (await dbSelect('updates', { select: 'id,likes', id: `eq.${id}`, limit: 1 }))[0]
  if (!row) throw new HttpError(404, '动态不存在')
  const likes = Number(row.likes || 0) + 1
  await dbUpdate('updates', { id: `eq.${id}` }, { likes }, 'id')
  return ok({ likes })
}

async function handleUpdateDelete(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const id = parseInt(ctx.params.id)
  const row = (await dbSelect('updates', { select: 'id,author_id', id: `eq.${id}`, limit: 1 }))[0]
  if (!row) throw new HttpError(404, '动态不存在')
  if (Number(row.author_id) !== u.id) throw new HttpError(403, '只能删除自己的动态')
  await dbDelete('updates', { id: `eq.${id}` })
  return ok(undefined, '已删除')
}

// ---------------------------------- 爱心活动 ----------------------------------
function withCovers(row: any) {
  const covers = row.cover_images
    ? String(row.cover_images).split(',').map((s) => s.trim()).filter(Boolean)
    : (row.cover_image ? [row.cover_image] : [])
  return { ...row, covers }
}

async function handleActivityList(ctx: Ctx) {
  const q = ctx.query
  const p = Math.max(1, parseInt(q.page) || 1)
  const ps = Math.max(1, Math.min(parseInt(q.pageSize) || 10, 50))
  const where: Query = {}
  if (q.status === 'ongoing' || q.status === 'ended') where.status = `eq.${q.status}`
  if (q.category) where.category = `eq.${q.category}`
  if (q.kw) where.or = `(title.ilike.${oq(q.kw)},summary.ilike.${oq(q.kw)})`
  const rows = await dbSelect('activities', {
    ...where,
    select: 'id,title,summary,cover_image,cover_images,category,location,event_date,organizer,views,likes,status,author_id,created_at'
  })
  const all = rows.map(withCovers)
  all.sort((a, b) => (a.status === 'ongoing' ? 0 : 1) - (b.status === 'ongoing' ? 0 : 1)
    || String(b.created_at).localeCompare(String(a.created_at)) || Number(b.id) - Number(a.id))
  const total = all.length
  const list = all.slice((p - 1) * ps, p * ps)
  return ok({ list, total, page: p, pageSize: ps })
}

async function handleActivityDetail(ctx: Ctx) {
  const id = parseInt(ctx.params.id)
  const item = (await dbSelect('activities', { id: `eq.${id}`, limit: 1 }))[0]
  if (!item) throw new HttpError(404, '活动不存在')
  const views = Number(item.views || 0) + 1
  await dbUpdate('activities', { id: `eq.${id}` }, { views }, 'id')
  item.views = views
  const org = item.author_id ? (await getUsersByIds([item.author_id])).get(Number(item.author_id)) : null
  item.organizer_name = org ? org.name : null
  return ok(withCovers(item))
}

async function handleActivityLike(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const id = parseInt(ctx.params.id)
  const a = (await dbSelect('activities', { select: 'id,likes', id: `eq.${id}`, limit: 1 }))[0]
  if (!a) throw new HttpError(404, '活动不存在')
  const likes = Number(a.likes || 0) + 1
  await dbUpdate('activities', { id: `eq.${id}` }, { likes }, 'id')
  return ok({ likes })
}

// ---------------------------------- 用户 ----------------------------------
async function handleUserProfile(ctx: Ctx) {
  const raw = String(ctx.params.id || '').trim()
  const me = await optionalAuth(ctx.req)
  // 支持用内部 id 或毛孩号（注册年份 4 位 + 10 位序号，共 14 位）访问主页
  const byPetNo = raw.length > 10
  const uRow = (await dbSelect('users', {
    select: 'id,name,avatar,bio,cover,pet_no,followers_public,role,verified,org_verified,org_name,created_at',
    ...(byPetNo ? { pet_no: `eq.${raw}` } : { id: `eq.${parseInt(raw)}` }), limit: 1
  }))[0]
  if (!uRow) throw new HttpError(404, '用户不存在')
  const id = Number(uRow.id)
  uRow.verified = !!uRow.verified
  uRow.org_verified = !!uRow.org_verified
  uRow.followers_public = uRow.followers_public !== 0

  const postsRaw = await dbSelect('posts', {
    select: 'id,title,content,image_path,tags,category,category_src,likes,created_at',
    author_id: `eq.${id}`, order: 'created_at.desc,id.desc', limit: 100
  })
  const pids = postsRaw.map((p) => p.id)
  const cRows = pids.length ? await dbSelect('post_comments', { select: 'post_id', post_id: inList(pids) }) : []
  const cc = new Map<number, number>()
  for (const c of cRows) cc.set(Number(c.post_id), (cc.get(Number(c.post_id)) || 0) + 1)
  const posts = postsRaw.map((p) => ({ ...p, comments: cc.get(Number(p.id)) || 0 }))

  const upsRaw = await dbSelect('updates', {
    select: 'id,animal_id,source,title,content,image_path,likes,created_at,pet_name,condition_note,rescue_status,health_info',
    author_id: `eq.${id}`, order: 'created_at.desc,id.desc', limit: 100
  })
  const amap = await getAnimalsByIds(upsRaw.map((x) => x.animal_id))
  const updates = upsRaw.map((x) => {
    const a = amap.get(Number(x.animal_id))
    return { ...x, animal_name: a?.name ?? null, animal_type: a?.type ?? null }
  })
  const likes = posts.reduce((s, p) => s + Number(p.likes || 0), 0) + updates.reduce((s, x) => s + Number(x.likes || 0), 0)
  const [followers, following, follow] = await Promise.all([
    dbCount('follows', { following_id: `eq.${id}` }),
    dbCount('follows', { follower_id: `eq.${id}` }),
    followRelation(me?.id ?? null, id)
  ])
  // 关注者隐私：关闭公开后，仅本人仍可看到关注者名单与数量
  const canSeeFollowers = uRow.followers_public || (!!me && Number(me.id) === id)
  return ok({
    user: uRow, posts, updates,
    counts: { posts: posts.length, updates: updates.length, likes, followers: canSeeFollowers ? followers : null, following },
    followers: canSeeFollowers ? followers : null,
    followers_hidden: !canSeeFollowers,
    following, follow
  })
}

async function handleUserList(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  requireRole(u, 'admin')
  const q = ctx.query
  const p = Math.max(1, parseInt(q.page) || 1)
  const ps = Math.max(1, Math.min(parseInt(q.pageSize) || 10, 50))
  const where: Query = {}
  if (q.role) where.role = `eq.${q.role}`
  if (q.keyword) {
    const v = oq(q.keyword)
    where.or = `(username.ilike.${v},name.ilike.${v})`
  }
  const total = await dbCount('users', where)
  const list = await dbSelect('users', {
    ...where, select: 'id,username,name,avatar,bio,role,phone,disabled,created_at,pet_no', order: 'id.desc', limit: ps, offset: (p - 1) * ps
  })
  return ok({ list, total, page: p, pageSize: ps })
}

async function handleUserUpdate(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  requireRole(u, 'admin')
  const id = parseInt(ctx.params.id)
  const b = (await ctx.body()) || {}
  if (id === u.id && b.disabled) throw new HttpError(422, '不能禁用自己')
  const target = (await dbSelect('users', { select: 'id', id: `eq.${id}`, limit: 1 }))[0]
  if (!target) throw new HttpError(404, '用户不存在')
  const patch: Record<string, unknown> = {}
  if (b.role !== undefined && b.role !== null) patch.role = b.role
  if (b.disabled !== undefined && b.disabled !== null) patch.disabled = b.disabled ? 1 : 0
  if (Object.keys(patch).length) await dbUpdate('users', { id: `eq.${id}` }, patch, 'id')
  return ok()
}

// 本人编辑主页资料：昵称 / 个性签名 / 头像 / 隐私设置（登录名 username 不作为展示名修改，避免破坏登录凭据）
async function handleMyProfileUpdate(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const b = (await ctx.body()) || {}
  const patch: Record<string, unknown> = {}
  if (b.name !== undefined) {
    const name = String(b.name ?? '').trim()
    if (!name) throw new HttpError(422, '昵称不能为空')
    if (name.length > 20) throw new HttpError(422, '昵称最多 20 个字')
    patch.name = name
  }
  if (b.bio !== undefined) {
    const bio = String(b.bio ?? '').trim()
    if (bio.length > 120) throw new HttpError(422, '个性签名最多 120 个字')
    patch.bio = bio || null
  }
  if (b.avatar !== undefined) {
    if (b.avatar === null || b.avatar === '') patch.avatar = null
    else {
      const p = ownUploadPath(b.avatar)
      if (!p) throw new HttpError(422, '头像必须是本站上传的图片')
      patch.avatar = p
    }
  }
  if (b.cover !== undefined) {
    if (b.cover === null || b.cover === '') patch.cover = null
    else {
      const p = ownUploadPath(b.cover)
      if (!p) throw new HttpError(422, '背景图必须是本站上传的图片')
      patch.cover = p
    }
  }
  if (b.followers_public !== undefined) {
    if (![true, false, 0, 1].includes(b.followers_public)) throw new HttpError(422, '关注者公开设置不正确')
    patch.followers_public = b.followers_public ? 1 : 0
  }
  if (Object.keys(patch).length) await dbUpdate('users', { id: `eq.${u.id}` }, patch, 'id')
  const row = (await dbSelect('users', {
    select: 'id,username,name,avatar,bio,cover,followers_public,role,phone,verified,org_verified,org_name,pet_no', id: `eq.${u.id}`, limit: 1
  }))[0]
  if (!row) throw new HttpError(401, '用户不存在')
  row.verified = !!row.verified
  row.org_verified = !!row.org_verified
  row.followers_public = row.followers_public !== 0
  return ok(row)
}

// ---------------------------------- 关注 / 私信 ----------------------------------
// 规则：
//   1. 关注对方后才能主动发私信；对方给你发过消息后，你无需回关也可以回复；
//   2. 单向关注（未互关）时一轮只能发 1 条：发出后要等对方回复，才能继续发下一条；
//   3. 双方互相关注（双向关注）后不限条数；
//   4. 取关导致不再是互关时，恢复「一轮 1 条、等对方回复」的节奏。
function buildRelation(
  is_following: boolean, follows_me: boolean, sent_count: number,
  last_sender: 'me' | 'them' | null = null, has_received = false
) {
  const mutual = is_following && follows_me
  const maySend = mutual || ((is_following || has_received) && last_sender !== 'me')
  const can_send = maySend
  let reason = 'ok'
  if (!can_send) {
    if (last_sender === 'me') reason = 'waiting_reply'
    else if (!is_following) reason = follows_me ? 'follow_back' : 'need_follow'
    else reason = 'waiting_reply'
  }
  return {
    is_following, follows_me, mutual, sent_count, has_received, last_sender,
    remaining: mutual ? null : (can_send ? 1 : 0),
    can_send, reason
  }
}

async function followRelation(meId: number | null, otherId: number) {
  if (!meId) {
    return {
      is_following: false, follows_me: false, mutual: false, sent_count: 0,
      has_received: false, last_sender: null, remaining: 1, can_send: false, reason: 'login_required'
    }
  }
  const [a, b, sent, received, lastMine, lastTheirs] = await Promise.all([
    dbCount('follows', { follower_id: `eq.${meId}`, following_id: `eq.${otherId}` }),
    dbCount('follows', { follower_id: `eq.${otherId}`, following_id: `eq.${meId}` }),
    dbCount('messages', { sender_id: `eq.${meId}`, receiver_id: `eq.${otherId}` }),
    dbCount('messages', { sender_id: `eq.${otherId}`, receiver_id: `eq.${meId}` }),
    dbSelect('messages', { select: 'id', sender_id: `eq.${meId}`, receiver_id: `eq.${otherId}`, order: 'id.desc', limit: 1 }),
    dbSelect('messages', { select: 'id', sender_id: `eq.${otherId}`, receiver_id: `eq.${meId}`, order: 'id.desc', limit: 1 })
  ])
  const mineId = Number(lastMine[0]?.id || 0)
  const theirsId = Number(lastTheirs[0]?.id || 0)
  const lastSender: 'me' | 'them' | null = !mineId && !theirsId ? null : (mineId > theirsId ? 'me' : 'them')
  return buildRelation(a > 0, b > 0, sent, lastSender, received > 0)
}

async function handleUserFollow(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const targetId = parseInt(ctx.params.id)
  if (!targetId) throw new HttpError(404, '用户不存在')
  if (targetId === u.id) throw new HttpError(422, '不能关注自己')
  const target = await getPublicUser(targetId)
  if (!target) throw new HttpError(404, '用户不存在')
  const exist = await dbCount('follows', { follower_id: `eq.${u.id}`, following_id: `eq.${targetId}` })
  if (!exist) await dbInsert('follows', { follower_id: u.id, following_id: targetId })
  const [followers, relation] = await Promise.all([
    dbCount('follows', { following_id: `eq.${targetId}` }),
    followRelation(u.id, targetId)
  ])
  return ok({ following: true, followers, relation }, '已关注')
}

async function handleUserUnfollow(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const targetId = parseInt(ctx.params.id)
  if (!targetId) throw new HttpError(404, '用户不存在')
  if (targetId === u.id) throw new HttpError(422, '不能取消关注自己')
  const target = await getPublicUser(targetId)
  if (!target) throw new HttpError(404, '用户不存在')
  await dbDelete('follows', { follower_id: `eq.${u.id}`, following_id: `eq.${targetId}` })
  const [followers, relation] = await Promise.all([
    dbCount('follows', { following_id: `eq.${targetId}` }),
    followRelation(u.id, targetId)
  ])
  return ok({ following: false, followers, relation }, '已取消关注')
}

async function handleMyFollowingIds(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const rows = await dbSelect('follows', { select: 'following_id', follower_id: `eq.${u.id}` })
  return ok({ ids: rows.map((r) => Number(r.following_id)) })
}

async function handleUserFollowList(ctx: Ctx, kind: 'followers' | 'following') {
  const userId = parseInt(ctx.params.id)
  if (!userId) throw new HttpError(404, '用户不存在')
  const target = await getPublicUser(userId)
  if (!target) throw new HttpError(404, '用户不存在')
  const me = await optionalAuth(ctx.req)
  const p = Math.max(1, parseInt(ctx.query.page) || 1)
  const ps = Math.min(50, Math.max(1, parseInt(ctx.query.pageSize) || 20))
  const isFollowers = kind === 'followers'
  if (isFollowers && target.followers_public === 0 && (!me || Number(me.id) !== userId)) {
    throw new HttpError(403, '该用户未公开关注者列表')
  }
  const whereCol = isFollowers ? 'following_id' : 'follower_id'
  const pickCol = isFollowers ? 'follower_id' : 'following_id'
  const total = await dbCount('follows', { [whereCol]: `eq.${userId}` })
  const rows = await dbSelect('follows', {
    [whereCol]: `eq.${userId}`, order: `created_at.desc,${pickCol}.desc`, limit: ps, offset: (p - 1) * ps
  })
  const ids = rows.map((r) => Number(r[pickCol]))
  const umap = await getPublicUsersByIds(ids)
  let mine = new Set<number>()
  if (me && ids.length) {
    const mr = await dbSelect('follows', { follower_id: `eq.${me.id}`, following_id: inList(ids) })
    mine = new Set(mr.map((r) => Number(r.following_id)))
  }
  const list = rows.map((r) => {
    const uid = Number(r[pickCol])
    const x = umap.get(uid)
    if (!x || x.disabled) return null
    const { disabled: _disabled, ...pub } = x
    return { ...pub, followed_at: r.created_at, is_following: mine.has(uid) }
  }).filter(Boolean)
  return ok({ list, total, page: p, pageSize: ps })
}

// 用户的社区互动记录：收藏 / 点赞 / 浏览过哪些帖子（按时间倒序）
async function handleUserInteractions(ctx: Ctx) {
  const userId = parseInt(ctx.params.id)
  if (!userId) throw new HttpError(404, '用户不存在')
  const target = await getPublicUser(userId)
  if (!target) throw new HttpError(404, '用户不存在')
  const type = ['favorites', 'likes', 'views'].includes(ctx.query.type) ? ctx.query.type : 'favorites'
  const conf = ({
    favorites: { table: 'post_favorites', timeCol: 'created_at' },
    likes: { table: 'post_likes', timeCol: 'created_at' },
    views: { table: 'post_views', timeCol: 'viewed_at' }
  } as const)[type as 'favorites' | 'likes' | 'views']
  const p = Math.max(1, parseInt(ctx.query.page) || 1)
  const ps = Math.min(50, Math.max(1, parseInt(ctx.query.pageSize) || 20))
  const total = await dbCount(conf.table, { user_id: `eq.${userId}` })
  const rows = await dbSelect(conf.table, {
    user_id: `eq.${userId}`, order: `${conf.timeCol}.desc,post_id.desc`, limit: ps, offset: (p - 1) * ps
  })
  const ids = rows.map((r) => Number(r.post_id))
  if (!ids.length) return ok({ list: [], total, page: p, pageSize: ps, type })
  const posts = await dbSelect('posts', {
    select: 'id,author_id,title,content,image_path,tags,category,category_src,likes,created_at', id: inList(ids)
  })
  const pmap = new Map(posts.map((x) => [Number(x.id), x]))
  const [umap, fans, cRows, me] = await Promise.all([
    getUsersByIds(posts.map((x) => x.author_id)),
    getAuthorFollowerCounts(posts.map((x) => x.author_id)),
    dbSelect('post_comments', { select: 'post_id', post_id: inList(ids) }),
    optionalAuth(ctx.req)
  ])
  const cc = new Map<number, number>()
  for (const c of cRows) cc.set(Number(c.post_id), (cc.get(Number(c.post_id)) || 0) + 1)
  let list: any[] = rows.map((r) => {
    const x = pmap.get(Number(r.post_id))
    if (!x) return null
    return {
      ...x,
      author_name: umap.get(Number(x.author_id))?.name ?? null,
      author_followers: fans.get(Number(x.author_id)) ?? null,
      comments: cc.get(Number(x.id)) || 0,
      interacted_at: (r as any)[conf.timeCol]
    }
  }).filter(Boolean)
  list = await attachPostInteractions(list, me?.id ?? null)
  return ok({ list, total, page: p, pageSize: ps, type })
}

async function handleMessagesUnread(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const count = await dbCount('messages', { receiver_id: `eq.${u.id}`, is_read: 'eq.0' })
  return ok({ count })
}

async function handleMessageConversations(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const rows = await dbSelect('messages', {
    or: `(sender_id.eq.${u.id},receiver_id.eq.${u.id})`, order: 'id.desc'
  })
  if (!rows.length) return ok({ list: [], total_unread: 0 })
  const peerMap = new Map<number, { last: any; unread: number; received: number }>()
  for (const m of rows) {
    const peer = Number(m.sender_id) === u.id ? Number(m.receiver_id) : Number(m.sender_id)
    let item = peerMap.get(peer)
    if (!item) { item = { last: m, unread: 0, received: 0 }; peerMap.set(peer, item) }
    if (Number(m.receiver_id) === u.id) {
      if (!m.is_read) item.unread += 1
      item.received += 1
    }
  }
  const peerIds = [...peerMap.keys()]
  const [umap, myFollowingRows, myFollowerRows, sentRows] = await Promise.all([
    getPublicUsersByIds(peerIds),
    dbSelect('follows', { follower_id: `eq.${u.id}`, following_id: inList(peerIds) }),
    dbSelect('follows', { following_id: `eq.${u.id}`, follower_id: inList(peerIds) }),
    dbSelect('messages', { select: 'receiver_id', sender_id: `eq.${u.id}` })
  ])
  const followingSet = new Set(myFollowingRows.map((r) => Number(r.following_id)))
  const followerSet = new Set(myFollowerRows.map((r) => Number(r.follower_id)))
  const sentMap = new Map<number, number>()
  for (const r of sentRows) sentMap.set(Number(r.receiver_id), (sentMap.get(Number(r.receiver_id)) || 0) + 1)

  const list: any[] = []
  for (const [peer, item] of peerMap) {
    const user = umap.get(peer)
    if (!user || user.disabled) continue
    const { disabled: _disabled, ...pub } = user
    const lastSender: 'me' | 'them' = Number(item.last.sender_id) === u.id ? 'me' : 'them'
    const rel = buildRelation(
      followingSet.has(peer), followerSet.has(peer), sentMap.get(peer) || 0,
      lastSender, item.received > 0
    )
    list.push({
      user: pub,
      last_message: {
        id: item.last.id, sender_id: item.last.sender_id, receiver_id: item.last.receiver_id,
        content: item.last.content, is_read: !!item.last.is_read, created_at: item.last.created_at
      },
      unread: item.unread,
      ...rel
    })
  }
  const total_unread = list.reduce((s, c) => s + c.unread, 0)
  return ok({ list, total_unread })
}

async function handleMessageWith(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const targetId = parseInt(ctx.params.id)
  if (!targetId) throw new HttpError(404, '用户不存在')
  if (targetId === u.id) throw new HttpError(422, '不能给自己发私信')
  const user = await getPublicUser(targetId)
  if (!user) throw new HttpError(404, '用户不存在')

  // 打开会话即把对方发来的未读标为已读
  await dbUpdate('messages', {
    sender_id: `eq.${targetId}`, receiver_id: `eq.${u.id}`, is_read: 'eq.0'
  }, { is_read: 1 }, 'id')
  const rows = await dbSelect('messages', {
    or: `(sender_id.eq.${u.id},receiver_id.eq.${u.id})`, order: 'id.asc'
  })
  const messages = rows
    .filter((m) => (Number(m.sender_id) === u.id && Number(m.receiver_id) === targetId) ||
                   (Number(m.sender_id) === targetId && Number(m.receiver_id) === u.id))
    .map((m) => ({ ...m, is_read: !!m.is_read }))
  const relation = await followRelation(u.id, targetId)
  return ok({ user, relation, messages })
}

async function handleMessageSend(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const b = (await ctx.body()) || {}
  const receiverId = parseInt(b.receiver_id)
  const content = String(b.content == null ? '' : b.content).trim()
  if (!receiverId) throw new HttpError(422, '收件人不能为空')
  if (receiverId === u.id) throw new HttpError(422, '不能给自己发私信')
  if (!content) throw new HttpError(422, '消息内容不能为空')
  if (content.length > 500) throw new HttpError(422, '消息最多 500 字')
  const target = await getPublicUser(receiverId)
  if (!target) throw new HttpError(404, '用户不存在')

  const relation = await followRelation(u.id, receiverId)
  if (!relation.can_send) {
    if (relation.reason === 'waiting_reply') {
      throw new HttpError(403, '你已发送消息，等待对方回复后才能继续发送', { waitingReply: true, limitReached: true, reason: 'waiting_reply', relation })
    }
    if (!relation.is_following) {
      throw new HttpError(403, '请先关注对方再发送私信', { needFollow: true, reason: relation.follows_me ? 'follow_back' : 'need_follow', relation })
    }
    throw new HttpError(403, '暂时无法发送，请稍后再试', { reason: relation.reason, relation })
  }
  const [row] = await dbInsert('messages', { sender_id: u.id, receiver_id: receiverId, content })
  const nextRelation = await followRelation(u.id, receiverId)
  return ok({ message: { ...row, is_read: !!row.is_read }, relation: nextRelation }, '发送成功')
}

// ---------------------------------- 企业 / 机构认证 ----------------------------------
async function handleOrgCertMy(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const uRow = (await dbSelect('users', {
    select: 'org_verified,org_name,phone,verified', id: `eq.${u.id}`, limit: 1
  }))[0]
  const cert = (await dbSelect('org_certifications', { user_id: `eq.${u.id}`, order: 'id.desc', limit: 1 }))[0]
  return ok({
    cert: cert || null,
    org_verified: !!uRow?.org_verified,
    org_name: uRow?.org_name || null,
    verified: !!uRow?.verified,
    phone: uRow?.phone || null
  })
}

async function handleOrgCertApply(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  await requireVerified(u, '申请机构认证需先完成实名认证')
  const b = (await ctx.body()) || {}
  const orgName = String(b.orgName || '').trim()
  const licenseNo = String(b.licenseNo || '').trim()
  const contactName = String(b.contactName || '').trim()
  const contactPhone = String(b.contactPhone || '').trim()
  const address = String(b.address || '').trim()
  const description = String(b.description || '').trim()
  if (orgName.length < 2 || orgName.length > 60) throw new HttpError(422, '机构名称需 2–60 字')
  if (licenseNo.length > 40) throw new HttpError(422, '统一社会信用代码过长')
  if (contactPhone && !/^[\d\-()\s]{7,20}$/.test(contactPhone)) throw new HttpError(422, '联系电话格式不正确')
  if (description.length > 500) throw new HttpError(422, '资质说明最多 500 字')
  if (!description) throw new HttpError(422, '请填写机构资质 / 业务范围说明')

  const old = (await dbSelect('org_certifications', { user_id: `eq.${u.id}`, order: 'id.desc', limit: 1 }))[0]
  if (old?.status === 'approved') throw new HttpError(409, '你已通过机构认证，无需重复申请')
  if (old?.status === 'pending') throw new HttpError(409, '认证申请审核中，请耐心等待')

  if (old) {
    await dbUpdate('org_certifications', { id: `eq.${old.id}` }, {
      org_name: orgName, license_no: licenseNo || null, contact_name: contactName || null,
      contact_phone: contactPhone || null, address: address || null, description,
      status: 'pending', review_note: null, reviewer_id: null, reviewed_at: null, created_at: now()
    }, 'id')
    return ok({ id: old.id, status: 'pending' }, '已重新提交认证申请')
  }
  const [row] = await dbInsert('org_certifications', {
    user_id: u.id, org_name: orgName, license_no: licenseNo || null, contact_name: contactName || null,
    contact_phone: contactPhone || null, address: address || null, description, status: 'pending'
  }, 'id,status')
  return ok({ id: row.id, status: row.status }, '认证申请已提交，等待管理员审核')
}

async function handleOrgCertList(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  requireRole(u, 'admin')
  const q = ctx.query
  const p = Math.max(1, parseInt(q.page) || 1)
  const ps = Math.max(1, Math.min(parseInt(q.pageSize) || 10, 50))
  const where: Query = {}
  if (['pending', 'approved', 'rejected'].includes(q.status)) where.status = `eq.${q.status}`
  const rows = await dbSelect('org_certifications', { ...where, order: 'created_at.desc,id.desc' })
  const umap = await getUsersByIds(rows.flatMap((c) => [c.user_id, c.reviewer_id]))
  const all = rows.map((c) => {
    const us = umap.get(Number(c.user_id))
    const rev = c.reviewer_id ? umap.get(Number(c.reviewer_id)) : null
    return {
      ...c, username: us?.username ?? null, user_name: us?.name ?? null, user_phone: us?.phone ?? null,
      reviewer_name: rev?.name ?? null
    }
  })
  all.sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1)
    || String(b.created_at).localeCompare(String(a.created_at)) || Number(b.id) - Number(a.id))
  const total = all.length
  const list = all.slice((p - 1) * ps, p * ps)
  return ok({ list, total, page: p, pageSize: ps })
}

async function handleOrgCertReview(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  requireRole(u, 'admin')
  const id = parseInt(ctx.params.id)
  const { action, note } = (await ctx.body()) || {}
  if (!['approve', 'reject'].includes(action)) throw new HttpError(422, '审核操作不正确')
  const c = (await dbSelect('org_certifications', { id: `eq.${id}`, limit: 1 }))[0]
  if (!c) throw new HttpError(404, '认证申请不存在')
  if (c.status !== 'pending') throw new HttpError(409, '该申请已审核')
  const reviewNote = String(note || '').trim().slice(0, 200) || (action === 'approve' ? '资料核验通过' : '资料不符合要求')
  await dbUpdate('org_certifications', { id: `eq.${id}` }, {
    status: action === 'approve' ? 'approved' : 'rejected',
    review_note: reviewNote, reviewer_id: u.id, reviewed_at: now()
  }, 'id')
  if (action === 'approve') {
    await dbUpdate('users', { id: `eq.${c.user_id}` }, { org_verified: 1, org_name: c.org_name }, 'id')
  }
  return ok(undefined, action === 'approve' ? '已通过机构认证' : '已驳回申请')
}

// ---------------------------------- 救助记录 ----------------------------------
async function handleRescueList(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  const q = ctx.query
  const p = Math.max(1, parseInt(q.page) || 1)
  const ps = Math.max(1, Math.min(parseInt(q.pageSize) || 10, 50))
  const uRow = (await dbSelect('users', { select: 'role,org_verified', id: `eq.${u.id}`, limit: 1 }))[0]
  const canViewAll = ['volunteer', 'admin'].includes(uRow?.role) || !!uRow?.org_verified
  const where: Query = {}
  if (q.mine || !canViewAll) where.rescuer_id = `eq.${u.id}`
  if (q.animal_id) where.animal_id = `eq.${parseInt(q.animal_id)}`
  const total = await dbCount('rescue_records', where)
  const rows = await dbSelect('rescue_records', { ...where, order: 'created_at.desc', limit: ps, offset: (p - 1) * ps })
  const amap = await getAnimalsByIds(rows.map((r) => r.animal_id))
  const list = rows.map((r) => {
    const a = amap.get(Number(r.animal_id))
    return { ...r, animal_name: a?.name ?? null, aid: a?.id ?? r.animal_id, type: a?.type ?? null }
  })
  return ok({ list, total, page: p, pageSize: ps })
}

async function handleRescueCreate(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  await requireVerified(u, '登记救助涉及动物生命安全，请先完成实名认证')
  const b = (await ctx.body()) || {}
  const { action, description } = b
  if (!action) throw new HttpError(422, '救助动作必填')
  const img = ownUploadPath(b.image_path)
  const uRow = (await dbSelect('users', { select: 'role,org_verified', id: `eq.${u.id}`, limit: 1 }))[0]
  const canSetStatus = ['volunteer', 'admin'].includes(uRow?.role) || !!uRow?.org_verified
  const status = canSetStatus ? (b.status || 'observed') : 'observed'

  let animalId: number | null = b.animal_id ? parseInt(b.animal_id) : null
  if (animalId) {
    const a = (await dbSelect('animals', { id: `eq.${animalId}`, limit: 1 }))[0]
    if (!a) throw new HttpError(404, '动物不存在')
    const patch: Record<string, unknown> = {}
    if (b.health_note != null) patch.health_note = b.health_note
    if (b.vaccinated != null) patch.vaccinated = b.vaccinated ? 1 : 0
    if (b.neutered != null) patch.neutered = b.neutered ? 1 : 0
    if (b.status && canSetStatus) patch.status = b.status
    if (img && !a.cover_image) patch.cover_image = img
    if (b.latitude != null && b.longitude != null) {
      const lat = mapLat(b.latitude), lng = mapLng(b.longitude)
      if (lat !== null && lng !== null) { patch.latitude = lat; patch.longitude = lng }
    }
    if (Object.keys(patch).length) {
      patch.updated_at = now()
      await dbUpdate('animals', { id: `eq.${animalId}` }, patch, 'id')
    }
  } else {
    if (!b.name || !b.type) throw new HttpError(422, '新建动物需填名称和类型')
    const tp = detectTopic(b)
    const at = ADOPTION_TYPES.includes(b.adoption_type) ? b.adoption_type : 'stray'
    const contact = at === 'transfer' ? (String(b.transfer_contact || '').trim().slice(0, 80) || null) : null
    const [a] = await dbInsert('animals', {
      name: String(b.name), type: String(b.type), status,
      found_location: b.found_location || null, latitude: mapLat(b.latitude), longitude: mapLng(b.longitude),
      found_at: b.found_at || null,
      description: b.description || null, cover_image: img, created_by: u.id,
      topic: tp, adoption_type: at, transfer_contact: contact
    }, 'id')
    animalId = Number(a.id)
  }
  const [record] = await dbInsert('rescue_records', {
    animal_id: animalId, rescuer_id: u.id, action: String(action), description: description || null, image_path: img
  })
  return ok(record)
}

// ---------------------------------- 守护课堂（B 站视频搜索代理） ----------------------------------
const BILI_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
const BILI_CACHE_TTL = 10 * 60 * 1000
const BILI_COOKIE_TTL = 30 * 60 * 1000
const biliCookieCache = { value: '', at: 0 }
const biliSearchCache = new Map<string, { at: number; data: any }>()

async function getBiliCookie(): Promise<string> {
  if (biliCookieCache.value && Date.now() - biliCookieCache.at < BILI_COOKIE_TTL) return biliCookieCache.value
  const r = await fetch('https://api.bilibili.com/x/frontend/finger/spi', {
    headers: { 'User-Agent': BILI_UA, Referer: 'https://www.bilibili.com/' },
    signal: AbortSignal.timeout(8000)
  })
  const j: any = await r.json()
  const d = j.data || {}
  if (!d.b_3) throw new Error('no buvid')
  biliCookieCache.value = `buvid3=${d.b_3}; buvid4=${d.b_4 || ''}`
  biliCookieCache.at = Date.now()
  return biliCookieCache.value
}
const BILI_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' }
function stripHtml(s: unknown): string {
  return String(s || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#?\w+);/g, (m, k) => BILI_ENTITIES[k] || m)
    .replace(/\s+/g, ' ')
    .trim()
}
function normDuration(v: unknown): string {
  if (typeof v === 'string') return v
  const sec = parseInt(String(v)) || 0
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
}

async function handleVideoTopics() {
  return ok({ list: VIDEO_TOPICS })
}

// 守护课堂·视频初筛：内容必须与动物（宠物）相关，排除纯人类急救、剧情、游戏、电子宠物等无关内容
const VIDEO_ANIMAL_SPECIFIC = /猫|犬|狗|兔|仓鼠|龙猫|豚鼠|荷兰猪|刺猬|鹦鹉|鸟|龟|守宫|蜥蜴|爬宠|蛇|蛙|鱼|金鱼|锦鲤|蜜袋鼯|貂|猪|鸭|鹅|鸡|羊|牛|马|毛孩|萌宠|喵|汪星|毛孩子|主子|流浪动物|野生动物/
const VIDEO_ANIMAL_GENERIC = /宠物|兽医|铲屎官|动物|异宠/
const VIDEO_MEDICAL = /急救|抢救|心肺复苏|CPR|呕吐|腹泻|拉稀|感冒|发烧|发热|止血|外伤|出血|中毒|误食|骨折|摔伤|喂药|护理|绝育|驱虫|疫苗|生病|呼吸|窒息|中暑|烫伤|检查|治疗|手术|用药|麻醉|症状|处理|判断|应急|胀气|缺钙|补钙|幼崽|新生/
const VIDEO_BAN_TITLE = /电子宠物|宠物系统|宠物机器人|AI\s*萌宠|AI\s*宠物|ropet|虚拟宠物|游戏|短剧|漫剧|剧情|小说|漫画|动画|二次元|玩具|模型|盲盒|摆件|娃娃|滤镜|表情包|reaction|影视|搞笑|沙雕|名场面|盘点|面粉当宠物|当宠物养|宠物版|人间世|开箱|好物推荐|带货|广告|室友|校方|女主|男主|逆袭|重生|穿越|霸总|她默默|他默默|凭借动物医学/
const VIDEO_HUMAN_ONLY = /儿童|婴儿|婴幼儿|宝宝|孩子|新生儿|孕妇|成人|患者|人们|人群|人体|人类|海姆立克|心肺复苏术|急救课程|急救常识|急救技能|急救小知识|安全意识|安全教育/
function isAnimalVideo(title: string, desc: string, tag: string): boolean {
  const t = String(title || '')
  const extra = `${desc || ''} ${tag || ''}`
  if (!t) return false
  if (VIDEO_BAN_TITLE.test(t)) return false
  const specificInTitle = VIDEO_ANIMAL_SPECIFIC.test(t)
  const genericInTitle = VIDEO_ANIMAL_GENERIC.test(t)
  if (specificInTitle) return true
  if (genericInTitle) {
    // 只泛泛提「宠物/动物」的标题，需要同时有医疗/护理语境，避免娱乐、整活类内容混入
    if (VIDEO_MEDICAL.test(t)) return true
    if (VIDEO_MEDICAL.test(extra) && !VIDEO_HUMAN_ONLY.test(t)) return true
    return false
  }
  // 标题没有动物词：直接排除（避免人类急救、剧情、游戏等混进来）
  return false
}

async function fetchBiliVideoPage(keyword: string, rawPage: number): Promise<any[]> {
  const cookie = await getBiliCookie()
  const referer = 'https://search.bilibili.com/all?keyword=' + encodeURIComponent(keyword)
  const api = 'https://api.bilibili.com/x/web-interface/search/type?search_type=video&order=totalrank'
    + '&keyword=' + encodeURIComponent(keyword) + '&page=' + rawPage + '&page_size=30'
  const r = await fetch(api, {
    headers: { 'User-Agent': BILI_UA, Referer: referer, Cookie: cookie },
    signal: AbortSignal.timeout(8000)
  })
  const j: any = await r.json()
  if (j.code !== 0) throw new Error('bilibili code ' + j.code)
  const rows = (j.data && j.data.result) || []
  return rows.filter((x: any) => x && x.bvid).map((x: any) => ({
    bvid: x.bvid,
    title: stripHtml(x.title),
    cover: x.pic ? (String(x.pic).startsWith('//') ? 'https:' + x.pic : String(x.pic)) : '',
    author: x.author || '',
    duration: normDuration(x.duration),
    play: Number(x.play) || 0,
    pubdate: Number(x.pubdate) || 0,
    desc: stripHtml(x.description).slice(0, 80),
    tag: stripHtml(x.tag || ''),
    url: 'https://www.bilibili.com/video/' + x.bvid
  }))
}

async function handleVideoSearch(ctx: Ctx) {
  const q = ctx.query
  const keyword = String(q.keyword || '').trim().replace(/\s+/g, ' ').slice(0, 40)
  const page = Math.max(1, parseInt(q.page) || 1)
  const pageSize = 12
  if (!keyword) throw new HttpError(422, '请输入想了解的症状或关键词')
  const searchUrl = 'https://search.bilibili.com/all?keyword=' + encodeURIComponent(keyword)
  const cacheKey = keyword + '|' + page
  const hit = biliSearchCache.get(cacheKey)
  if (hit && Date.now() - hit.at < BILI_CACHE_TTL) return ok(hit.data)
  try {
    // 关键词本身不含动物词（比如只搜「感冒」）：自动补上「宠物」语境，保证结果与动物相关
    const query = (VIDEO_ANIMAL_SPECIFIC.test(keyword) || VIDEO_ANIMAL_GENERIC.test(keyword)) ? keyword : keyword + ' 宠物'
    let numResults = 0
    let numPages = 1
    const list: any[] = []
    const seen = new Set<string>()
    let rawPage = page
    // 初筛后不足一页时，顺延多取 1~2 个原始分页补足
    for (let round = 0; round < 3 && list.length < pageSize; round++, rawPage++) {
      let rows: any[] = []
      try {
        rows = await fetchBiliVideoPage(query, rawPage)
      } catch (e) {
        if (round === 0) throw e
        break
      }
      if (round === 0) {
        const meta = await fetch('https://api.bilibili.com/x/web-interface/search/type?search_type=video&order=totalrank&keyword='
          + encodeURIComponent(query) + '&page=' + page + '&page_size=1', {
          headers: { 'User-Agent': BILI_UA, Referer: searchUrl, Cookie: await getBiliCookie() },
          signal: AbortSignal.timeout(6000)
        }).then((r) => r.json()).catch(() => null)
        const data: any = meta?.data || {}
        numResults = Number(data.numResults) || 0
        numPages = Number(data.numPages) || 1
      }
      if (!rows.length) break
      for (const x of rows) {
        if (seen.has(x.bvid)) continue
        if (!isAnimalVideo(x.title, x.desc, x.tag)) continue
        seen.add(x.bvid)
        list.push({ bvid: x.bvid, title: x.title, cover: x.cover, author: x.author, duration: x.duration, play: x.play, pubdate: x.pubdate, desc: x.desc, url: x.url })
        if (list.length >= pageSize) break
      }
    }
    const data = {
      keyword, page, pageSize,
      total: numResults || list.length,
      totalPages: Math.min(numPages || 1, 50),
      list, searchUrl, source: 'bilibili'
    }
    biliSearchCache.set(cacheKey, { at: Date.now(), data })
    return ok(data)
  } catch (e) {
    console.warn('[videos] B 站搜索失败，回退到直达链接:', (e as Error)?.message)
    return ok({ keyword, page, pageSize, total: 0, totalPages: 0, list: [], searchUrl, source: 'link' })
  }
}

// ---------------------------------- 图片上传（Supabase Storage） ----------------------------------
async function handleUpload(ctx: Ctx) {
  const u = await requireAuth(ctx.req)
  await requireVerified(u)
  let form: FormData | null = null
  try { form = await ctx.req.formData() } catch { form = null }
  const file = form?.get('file')
  if (!file || typeof file === 'string') throw new HttpError(422, '请选择图片文件')
  const f = file as File
  if (!f.size) throw new HttpError(422, '请选择图片文件')
  if (f.size > MAX_UPLOAD_BYTES) throw new HttpError(422, '图片不能超过 5MB')
  const mime = String(f.type || '')
  if (!/^image\/(jpe?g|png|webp|gif)$/i.test(mime)) throw new HttpError(422, '仅支持 jpg / png / webp / gif 图片')

  const origName = String((f as any).name || '')
  const m = origName.match(/\.[A-Za-z0-9]+$/)
  let ext = m ? m[0].toLowerCase().slice(0, 6) : ''
  if (!/^\.[a-z0-9]{2,5}$/.test(ext)) {
    ext = mime.includes('png') ? '.png' : mime.includes('webp') ? '.webp' : mime.includes('gif') ? '.gif' : '.jpg'
  }
  const filename = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`
  const objectPath = `uploads/${filename}`
  const buf = await f.arrayBuffer()
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${STORAGE_BUCKET}/${objectPath}`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': mime,
      'x-upsert': 'true',
      'cache-control': '3600'
    },
    body: buf
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    console.error(`[upload] storage -> ${res.status} ${text.slice(0, 300)}`)
    throw new HttpError(500, '图片上传失败，请稍后重试')
  }
  const rel = `/uploads/${filename}`
  return ok({ url: `${PUBLIC_UPLOAD_PREFIX}${filename}`, path: rel })
}

// 兼容历史相对路径：GET /uploads/xxx → 302 跳转到存储公网地址
function handleLegacyUpload(ctx: Ctx): Response {
  const name = ctx.params.name || ''
  return new Response(null, { status: 302, headers: { Location: `${PUBLIC_UPLOAD_PREFIX}${name}` } })
}

// ===========================================================================
// 路由表（顺序即匹配优先级）
// ===========================================================================
type Handler = (ctx: Ctx) => unknown | Promise<unknown>
const ROUTES: Array<{ method: string; re: RegExp; handler: Handler }> = [
  { method: 'GET', re: /^\/$/, handler: handleRoot },
  { method: 'GET', re: /^\/health$/, handler: () => ok({ status: 'up' }) },

  { method: 'POST', re: /^\/auth\/register$/, handler: handleRegister },
  { method: 'POST', re: /^\/auth\/login$/, handler: handleLogin },
  { method: 'GET', re: /^\/auth\/me$/, handler: handleMe },
  { method: 'POST', re: /^\/auth\/verify$/, handler: handleVerify },

  { method: 'GET', re: /^\/animals\/meta\/summary$/, handler: handleAnimalSummary },
  { method: 'GET', re: /^\/animals$/, handler: handleAnimalList },
  { method: 'POST', re: /^\/animals$/, handler: handleAnimalCreate },
  { method: 'GET', re: /^\/animals\/(?<id>\d+)$/, handler: handleAnimalDetail },
  { method: 'PUT', re: /^\/animals\/(?<id>\d+)$/, handler: handleAnimalUpdate },
  { method: 'DELETE', re: /^\/animals\/(?<id>\d+)$/, handler: handleAnimalDelete },
  { method: 'POST', re: /^\/animals\/(?<id>\d+)\/applications$/, handler: handleApplicationCreate },

  { method: 'GET', re: /^\/applications\/mine$/, handler: handleMyApplications },
  { method: 'GET', re: /^\/applications$/, handler: handleApplicationList },
  { method: 'PATCH', re: /^\/applications\/(?<id>\d+)\/review$/, handler: handleApplicationReview },
  { method: 'PATCH', re: /^\/applications\/(?<id>\d+)\/cancel$/, handler: handleApplicationCancel },

  { method: 'GET', re: /^\/followups$/, handler: handleFollowupList },
  { method: 'PATCH', re: /^\/followups\/(?<id>\d+)$/, handler: handleFollowupUpdate },

  { method: 'GET', re: /^\/stats\/overview$/, handler: handleStatsOverview },
  { method: 'GET', re: /^\/stats\/trend$/, handler: handleStatsTrend },

  { method: 'GET', re: /^\/community\/categories$/, handler: handleCommunityCategories },
  { method: 'GET', re: /^\/community\/posts$/, handler: handleCommunityPosts },
  { method: 'POST', re: /^\/community\/posts$/, handler: handleCommunityPostCreate },
  { method: 'GET', re: /^\/community\/posts\/(?<id>\d+)$/, handler: handleCommunityPostDetail },
  { method: 'POST', re: /^\/community\/posts\/(?<id>\d+)\/like$/, handler: handleCommunityPostLike },
  { method: 'POST', re: /^\/community\/posts\/(?<id>\d+)\/favorite$/, handler: handleCommunityPostFavorite },
  { method: 'POST', re: /^\/community\/posts\/(?<id>\d+)\/comments$/, handler: handleCommunityCommentCreate },
  { method: 'POST', re: /^\/community\/posts\/(?<id>\d+)\/comments\/(?<cid>\d+)\/like$/, handler: handleCommunityCommentLike },
  { method: 'POST', re: /^\/community\/posts\/(?<id>\d+)\/comments\/(?<cid>\d+)\/dislike$/, handler: handleCommunityCommentDislike },
  { method: 'DELETE', re: /^\/community\/posts\/(?<id>\d+)\/comments\/(?<cid>\d+)$/, handler: handleCommunityCommentDelete },

  { method: 'GET', re: /^\/updates$/, handler: handleUpdateList },
  { method: 'POST', re: /^\/updates$/, handler: handleUpdateCreate },
  { method: 'POST', re: /^\/updates\/(?<id>\d+)\/like$/, handler: handleUpdateLike },
  { method: 'DELETE', re: /^\/updates\/(?<id>\d+)$/, handler: handleUpdateDelete },

  { method: 'GET', re: /^\/activities$/, handler: handleActivityList },
  { method: 'GET', re: /^\/activities\/(?<id>\d+)$/, handler: handleActivityDetail },
  { method: 'POST', re: /^\/activities\/(?<id>\d+)\/like$/, handler: handleActivityLike },

  { method: 'GET', re: /^\/users\/(?<id>\d+)\/profile$/, handler: handleUserProfile },
  { method: 'GET', re: /^\/users\/me\/following-ids$/, handler: handleMyFollowingIds },
  { method: 'POST', re: /^\/users\/(?<id>\d+)\/follow$/, handler: handleUserFollow },
  { method: 'DELETE', re: /^\/users\/(?<id>\d+)\/follow$/, handler: handleUserUnfollow },
  { method: 'GET', re: /^\/users\/(?<id>\d+)\/followers$/, handler: (ctx) => handleUserFollowList(ctx, 'followers') },
  { method: 'GET', re: /^\/users\/(?<id>\d+)\/following$/, handler: (ctx) => handleUserFollowList(ctx, 'following') },
  { method: 'GET', re: /^\/users\/(?<id>\d+)\/interactions$/, handler: handleUserInteractions },
  { method: 'GET', re: /^\/users$/, handler: handleUserList },
  { method: 'PATCH', re: /^\/users\/me\/profile$/, handler: handleMyProfileUpdate },
  { method: 'PATCH', re: /^\/users\/(?<id>\d+)$/, handler: handleUserUpdate },

  { method: 'GET', re: /^\/messages\/unread$/, handler: handleMessagesUnread },
  { method: 'GET', re: /^\/messages\/conversations$/, handler: handleMessageConversations },
  { method: 'GET', re: /^\/messages\/with\/(?<id>\d+)$/, handler: handleMessageWith },
  { method: 'POST', re: /^\/messages$/, handler: handleMessageSend },

  { method: 'GET', re: /^\/org-cert\/my$/, handler: handleOrgCertMy },
  { method: 'POST', re: /^\/org-cert\/apply$/, handler: handleOrgCertApply },
  { method: 'GET', re: /^\/org-cert$/, handler: handleOrgCertList },
  { method: 'PATCH', re: /^\/org-cert\/(?<id>\d+)\/review$/, handler: handleOrgCertReview },

  { method: 'GET', re: /^\/rescue-records$/, handler: handleRescueList },
  { method: 'POST', re: /^\/rescue-records$/, handler: handleRescueCreate },

  { method: 'GET', re: /^\/videos\/topics$/, handler: handleVideoTopics },
  { method: 'GET', re: /^\/videos\/search$/, handler: handleVideoSearch },

  { method: 'POST', re: /^\/upload$/, handler: handleUpload },
  { method: 'GET', re: /^\/uploads\/(?<name>.+)$/, handler: handleLegacyUpload }
]

// ===========================================================================
// HTTP 入口
// ===========================================================================
function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') || '*'
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Requested-With, apikey',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Max-Age': '86400',
    // 接口数据不缓存，数据更新后刷新即可看到最新内容
    'Cache-Control': 'no-store',
    Vary: 'Origin'
  }
}

function jsonRes(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors }
  })
}

// 兼容不同的函数前缀写法：
//   /functions/v1/api/animals、/api/animals、/animals 都解析为 /animals
function apiPath(url: URL): string {
  let p = url.pathname || '/'
  p = p.replace(/^\/functions\/v1\/[^/]+/, '')
  if (!p.startsWith('/')) p = '/' + p
  if (p.length > 1) p = p.replace(/\/+$/, '')
  if (p === '/api') p = '/'
  else if (p.startsWith('/api/')) p = p.slice(4)
  return p || '/'
}

Deno.serve(async (req: Request): Promise<Response> => {
  const cors = corsHeaders(req)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  try {
    if (!SERVICE_KEY) {
      console.error('[api] 缺少 SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEY 环境变量')
      return jsonRes({ code: 500, message: '服务端未配置数据库密钥' }, 500, cors)
    }
    const url = new URL(req.url)
    const path = apiPath(url)
    const query: Record<string, string> = {}
    url.searchParams.forEach((v, k) => { if (!(k in query)) query[k] = v })
    let bodyCache: any
    const ctx: Ctx = {
      req, url, query, params: {},
      body: async () => {
        if (bodyCache === undefined) bodyCache = await req.json().catch(() => ({}))
        return bodyCache
      }
    }
    for (const r of ROUTES) {
      if (r.method !== req.method) continue
      const m = path.match(r.re)
      if (!m) continue
      ctx.params = (m.groups || {}) as Record<string, string>
      const out = await r.handler(ctx)
      if (out instanceof Response) {
        const headers = new Headers(out.headers)
        for (const [k, v] of Object.entries(cors)) headers.set(k, v)
        return new Response(out.body, { status: out.status, headers })
      }
      return jsonRes(absUrlDeep(out), 200, cors)
    }
    return jsonRes({ code: 404, message: '接口不存在' }, 404, cors)
  } catch (e) {
    if (e instanceof HttpError) {
      return jsonRes({ code: e.status, message: e.message, ...(e.extra || {}) }, e.status, cors)
    }
    console.error('[api] 未处理异常', e)
    return jsonRes({ code: 500, message: '服务器错误' }, 500, cors)
  }
})
