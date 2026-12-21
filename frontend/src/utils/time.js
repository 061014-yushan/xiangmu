const pad = (n) => String(n).padStart(2, '0')

// 后端时间可能是：
//   · SQLite 本地时间 "2026-12-21 11:42:05"（北京时间，无时区）
//   · Supabase timestamptz "2026-12-21T03:42:05.123+00:00"（带时区）
export function parseTime(s) {
  if (!s) return null
  const str = String(s).trim()
  if (!str) return null
  const naive = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(str) && !/([zZ]|[+-]\d{2}:?\d{2})$/.test(str)
  const d = new Date(naive ? str.replace(' ', 'T') + '+08:00' : str)
  return isNaN(d.getTime()) ? null : d
}

// 会话列表：刚刚 / N 分钟前 / N 小时前 / N 天前 / 月-日
export function fmtRelative(s) {
  const d = parseTime(s)
  if (!d) return ''
  const now = new Date()
  const diff = (now.getTime() - d.getTime()) / 1000
  if (diff < 60) return '刚刚'
  if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前'
  if (diff < 86400) return Math.floor(diff / 3600) + ' 小时前'
  if (diff < 7 * 86400) return Math.floor(diff / 86400) + ' 天前'
  const sameYear = d.getFullYear() === now.getFullYear()
  return (sameYear ? '' : d.getFullYear() + '-') + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

// 聊天气泡：今天只显示 HH:mm，跨天显示 MM-DD HH:mm，跨年带年份
export function fmtChatTime(s) {
  const d = parseTime(s)
  if (!d) return ''
  const now = new Date()
  const hm = pad(d.getHours()) + ':' + pad(d.getMinutes())
  const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
  if (sameDay) return hm
  const md = pad(d.getMonth() + 1) + '-' + pad(d.getDate())
  return (d.getFullYear() === now.getFullYear() ? '' : d.getFullYear() + '-') + md + ' ' + hm
}
