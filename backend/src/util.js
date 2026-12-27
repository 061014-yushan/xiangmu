function pad(n) { return String(n).padStart(2, '0') }

function fmt(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function now() { return fmt(new Date()) }
function today() { return now().slice(0, 10) }
function addDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return fmt(d).slice(0, 10) }

// 校验并归一化地图选点坐标（GCJ-02）；无效值统一返回 null
function coord(v, min, max) {
  if (v === undefined || v === null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 1e6) / 1e6 : null
}
function latitude(v) { return coord(v, -90, 90) }
function longitude(v) { return coord(v, -180, 180) }

module.exports = { now, today, addDays, latitude, longitude }
