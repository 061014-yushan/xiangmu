import axios from 'axios'
import { toast } from '@/utils/toast'

const req = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  timeout: 20000
})

req.interceptors.request.use((cfg) => {
  const t = localStorage.getItem('token')
  if (t) cfg.headers.Authorization = 'Bearer ' + t
  return cfg
})

req.interceptors.response.use(
  (r) => r.data,
  (err) => {
    const status = err.response?.status
    const msg = err.response?.data?.message || err.message || '请求失败'
    const base = import.meta.env.BASE_URL || '/'
    const loginPath = base + 'login'
    const onLogin = location.pathname === loginPath || location.pathname === '/login'
    if (status !== 401 || onLogin) toast(msg)
    if (status === 401 && !onLogin) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      location.href = loginPath
    }
    return Promise.reject(new Error(msg))
  }
)

export default req
