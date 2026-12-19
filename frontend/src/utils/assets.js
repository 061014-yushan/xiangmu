// 静态资源地址解析：
// 本地开发 / 单端口部署（未设置 VITE_API_BASE_URL）时，/uploads/xxx 保持相对路径不变；
// 前端单独部署到静态托管并连接 Supabase Edge Function 时，把写死的 /uploads/xxx
// 映射到 Supabase Storage 的公网地址（与后端 API 返回的图片绝对地址保持一致）。
//
// 相关环境变量（frontend/.env.production）：
//   VITE_API_BASE_URL=https://<project-ref>.supabase.co/functions/v1
//   VITE_STORAGE_BASE_URL=https://<project-ref>.supabase.co/storage/v1/object/public/files/uploads/  （可选，默认按 API 地址推导）
const API_BASE = String(import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')

function resolveStorageBase() {
  const explicit = String(import.meta.env.VITE_STORAGE_BASE_URL || '').trim()
  if (explicit) return explicit.endsWith('/') ? explicit : explicit + '/'
  if (!API_BASE) return ''
  try {
    const origin = new URL(API_BASE, typeof location !== 'undefined' ? location.origin : 'http://localhost').origin
    return `${origin}/storage/v1/object/public/files/uploads/`
  } catch {
    return ''
  }
}

const STORAGE_BASE = resolveStorageBase()

export function assetUrl(p) {
  if (!p) return p
  if (/^(https?:)?\/\//i.test(p) || p.startsWith('data:') || p.startsWith('blob:')) return p
  if (STORAGE_BASE && p.startsWith('/uploads/')) return STORAGE_BASE + p.slice('/uploads/'.length)
  return p
}
