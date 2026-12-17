import api from '@/utils/request'

export const Auth = {
  login: (data) => api.post('/api/auth/login', data),
  register: (data) => api.post('/api/auth/register', data),
  me: () => api.get('/api/auth/me'),
  verify: (data) => api.post('/api/auth/verify', data)
}

export const Animals = {
  list: (params) => api.get('/api/animals', { params }),
  detail: (id) => api.get(`/api/animals/${id}`),
  create: (data) => api.post('/api/animals', data),
  update: (id, data) => api.put(`/api/animals/${id}`, data),
  remove: (id) => api.delete(`/api/animals/${id}`)
}

export const Rescue = {
  list: (params) => api.get('/api/rescue-records', { params }),
  create: (data) => api.post('/api/rescue-records', data)
}

export const Applications = {
  submit: (animalId, data) => api.post(`/api/animals/${animalId}/applications`, data),
  mine: (params) => api.get('/api/applications/mine', { params }),
  list: (params) => api.get('/api/applications', { params }),
  review: (id, data) => api.patch(`/api/applications/${id}/review`, data),
  cancel: (id) => api.patch(`/api/applications/${id}/cancel`)
}

export const Followups = {
  list: (params) => api.get('/api/followups', { params }),
  update: (id, data) => api.patch(`/api/followups/${id}`, data)
}

export const Users = {
  list: (params) => api.get('/api/users', { params }),
  update: (id, data) => api.patch(`/api/users/${id}`, data)
}

export const Stats = {
  overview: () => api.get('/api/stats/overview'),
  trend: (days) => api.get('/api/stats/trend', { params: { days } })
}

export const Community = {
  categories: () => api.get('/api/community/categories'),
  posts: (params) => api.get('/api/community/posts', { params }),
  post: (id) => api.get(`/api/community/posts/${id}`),
  create: (data) => api.post('/api/community/posts', data),
  like: (id) => api.post(`/api/community/posts/${id}/like`),
  comment: (id, data) => api.post(`/api/community/posts/${id}/comments`, data),
  delComment: (id, cid) => api.delete(`/api/community/posts/${id}/comments/${cid}`)
}

// 毛孩日记（救助中心动态 + 领养人分享）
export const Updates = {
  list: (params) => api.get('/api/updates', { params }),
  create: (data) => api.post('/api/updates', data),
  like: (id) => api.post(`/api/updates/${id}/like`),
  del: (id) => api.delete(`/api/updates/${id}`)
}

export const Upload = {
  // file: File 对象；移动端 input 加 capture 属性即可调起拍照
  upload: (file) => {
    const fd = new FormData()
    fd.append('file', file)
    return api.post('/api/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
  }
}
