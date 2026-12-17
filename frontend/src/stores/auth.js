import { defineStore } from 'pinia'
import api from '@/utils/request'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: localStorage.getItem('token') || '',
    user: JSON.parse(localStorage.getItem('user') || 'null')
  }),
  getters: {
    isLoggedIn: (s) => !!s.token,
    role: (s) => s.user?.role || '',
    verified: (s) => !!s.user?.verified
  },
  actions: {
    _save(d) { this.token = d.token; this.user = d.user; localStorage.setItem('token', d.token); localStorage.setItem('user', JSON.stringify(d.user)); return d.user },
    async login(username, password) { const d = (await api.post('/api/auth/login', { username, password })).data; return this._save(d) },
    async register(payload) { const d = (await api.post('/api/auth/register', payload)).data; return this._save(d) },
    async me() { const d = (await api.get('/api/auth/me')).data; this.user = d; localStorage.setItem('user', JSON.stringify(d)); return d },
    logout() { this.token = ''; this.user = null; localStorage.removeItem('token'); localStorage.removeItem('user') }
  }
})
