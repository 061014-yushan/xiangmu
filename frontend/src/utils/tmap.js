// 腾讯地图（合规国内地图服务）加载与导航链接工具
// 坐标统一为 GCJ-02（腾讯地图坐标系）
//
// 两种合规接入方式：
// 1) 默认场景：WorkBuddy 本地代理（index.html 中的 _TMapSecurityConfig 占位符由运行时替换，前端零 Key）
// 2) 自有 Key 场景：在 frontend/.env 中设置 VITE_TMAP_KEY（自行到腾讯位置服务开放平台申请，
//    占位文本见 frontend/.env.example），并配置 Referer 域名白名单；勿在前端代码里硬编码真实 Key。
const OWN_KEY = (import.meta.env.VITE_TMAP_KEY || '').trim()
const KEY_PLACEHOLDER = 'Please apply for your own key at the Tencent Location Service Open Platform and replace this placeholder'
let loadPromise = null

export function tmapMode() {
  if (OWN_KEY && OWN_KEY !== KEY_PLACEHOLDER && !OWN_KEY.includes('Please apply')) return 'key'
  const host = typeof window !== 'undefined' && window._TMapSecurityConfig?.serviceHost
  if (host && !host.includes('__WB_')) return 'proxy'
  return 'none'
}

export function loadTMap() {
  if (typeof window === 'undefined') return Promise.resolve(null)
  if (window.TMap) return Promise.resolve(window.TMap)
  const mode = tmapMode()
  if (mode === 'none') return Promise.resolve(null)
  if (loadPromise) return loadPromise
  // 自有 Key 与代理配置互斥，同时设置会导致地图空白
  if (mode === 'key') delete window._TMapSecurityConfig
  const url = 'https://map.qq.com/api/gljs?v=1.exp&libraries=service' +
    (mode === 'key' ? '&key=' + encodeURIComponent(OWN_KEY) : '')
  loadPromise = new Promise((resolve) => {
    const s = document.createElement('script')
    s.src = url
    s.async = true
    s.onload = () => resolve(window.TMap || null)
    s.onerror = () => { loadPromise = null; resolve(null) }
    document.head.appendChild(s)
  })
  return loadPromise
}

// 浏览器定位返回 WGS-84，转换为腾讯地图使用的 GCJ-02
export function wgs84ToGcj02(lat, lng) {
  const a = 6378245.0
  const ee = 0.00669342162296594323
  if (lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271) return [lat, lng]
  let dLat = -100 + 2 * lat + 3 * lng + 0.2 * lng * lng + 0.1 * lat * lng + 0.2 * Math.sqrt(Math.abs(lat))
  dLat += (20 * Math.sin(6 * lat * Math.PI) + 20 * Math.sin(2 * lat * Math.PI)) * 2 / 3
  dLat += (20 * Math.sin(lat * Math.PI) + 40 * Math.sin(lat / 3 * Math.PI)) * 2 / 3
  dLat += (160 * Math.sin(lat / 12 * Math.PI) + 320 * Math.sin(lat * Math.PI / 30)) * 2 / 3
  let dLng = 300 + lat + 2 * lng + 0.1 * lat * lat + 0.1 * lat * lng + 0.1 * Math.sqrt(Math.abs(lat))
  dLng += (20 * Math.sin(6 * lat * Math.PI) + 20 * Math.sin(2 * lat * Math.PI)) * 2 / 3
  dLng += (20 * Math.sin(lng * Math.PI) + 40 * Math.sin(lng / 3 * Math.PI)) * 2 / 3
  dLng += (150 * Math.sin(lng / 12 * Math.PI) + 300 * Math.sin(lng / 30 * Math.PI)) * 2 / 3
  const radLat = lat / 180 * Math.PI
  let magic = Math.sin(radLat)
  magic = 1 - ee * magic * magic
  const sqrtMagic = Math.sqrt(magic)
  dLat = (dLat * 180) / ((a * (1 - ee)) / (magic * sqrtMagic) * Math.PI)
  dLng = (dLng * 180) / (a / sqrtMagic * Math.cos(radLat) * Math.PI)
  return [Number((lat + dLat).toFixed(6)), Number((lng + dLng).toFixed(6))]
}

// 腾讯地图 URI API（免 Key）：一键唤起地图导航 / 查看位置
const REFERER = encodeURIComponent('毛孩之家')
export function navUri({ lat, lng, name = '救助地点', type = 'drive' }) {
  const t = ['drive', 'bus', 'walk'].includes(type) ? type : 'drive'
  const coord = hasCoords(lat, lng) ? `&tocoord=${Number(lat)},${Number(lng)}` : ''
  return `https://apis.map.qq.com/uri/v1/routeplan?type=${t}&to=${encodeURIComponent(name)}${coord}&policy=0&referer=${REFERER}`
}
export function markerUri({ lat, lng, name = '救助地点' }) {
  return `https://apis.map.qq.com/uri/v1/marker?marker=coord:${Number(lat)},${Number(lng)};title:${encodeURIComponent(name)}&referer=${REFERER}`
}
export function hasCoords(lat, lng) {
  const a = Number(lat), b = Number(lng)
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 && (a !== 0 || b !== 0)
}
