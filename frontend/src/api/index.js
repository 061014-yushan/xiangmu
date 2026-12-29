import api from '@/utils/request'

export const Auth = {
  login: (data) => api.post('/api/auth/login', data),
  register: (data) => api.post('/api/auth/register', data),
  me: () => api.get('/api/auth/me'),
  verify: (data) => api.post('/api/auth/verify', data)
}

export const Animals = {
  list: (params) => api.get('/api/animals', { params }),
  summary: () => api.get('/api/animals/meta/summary'),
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
  update: (id, data) => api.patch(`/api/users/${id}`, data),
  updateMe: (data) => api.patch('/api/users/me/profile', data)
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
  favorite: (id) => api.post(`/api/community/posts/${id}/favorite`),
  comment: (id, data) => api.post(`/api/community/posts/${id}/comments`, data),
  likeComment: (id, cid) => api.post(`/api/community/posts/${id}/comments/${cid}/like`),
  dislikeComment: (id, cid) => api.post(`/api/community/posts/${id}/comments/${cid}/dislike`),
  delComment: (id, cid) => api.delete(`/api/community/posts/${id}/comments/${cid}`)
}

// 救助日记（原毛孩日记：救助中心动态 + 领养人分享，已并入守护驿站）
export const Updates = {
  list: (params) => api.get('/api/updates', { params }),
  create: (data) => api.post('/api/updates', data),
  like: (id) => api.post(`/api/updates/${id}/like`),
  del: (id) => api.delete(`/api/updates/${id}`)
}

// 爱心活动（首页推文式链接 + 详情页）
export const Activities = {
  list: (params) => api.get('/api/activities', { params }),
  detail: (id) => api.get(`/api/activities/${id}`),
  like: (id) => api.post(`/api/activities/${id}/like`)
}

// 用户个人主页（公开，展示该用户发布的动态）
export const Profiles = {
  get: (id) => api.get(`/api/users/${id}/profile`),
  interactions: (id, params) => api.get(`/api/users/${id}/interactions`, { params })
}

// 关注 / 粉丝（关注后才能主动发私信；单向关注一次 1 条、等对方回复后继续；互关不限）
export const Social = {
  follow: (id) => api.post(`/api/users/${id}/follow`),
  unfollow: (id) => api.delete(`/api/users/${id}/follow`),
  followers: (id, params) => api.get(`/api/users/${id}/followers`, { params }),
  following: (id, params) => api.get(`/api/users/${id}/following`, { params }),
  myFollowingIds: () => api.get('/api/users/me/following-ids')
}

// 私信
export const Messages = {
  unread: () => api.get('/api/messages/unread'),
  conversations: () => api.get('/api/messages/conversations'),
  with: (userId) => api.get(`/api/messages/with/${userId}`),
  send: (data) => api.post('/api/messages', data)
}

// 企业 / 救助机构认证（个人中心申请 → 管理员审核）
export const OrgCert = {
  my: () => api.get('/api/org-cert/my'),
  apply: (data) => api.post('/api/org-cert/apply', data),
  list: (params) => api.get('/api/org-cert', { params }),
  review: (id, data) => api.patch(`/api/org-cert/${id}/review`, data)
}

// 守护课堂：宠物急救 / 护理视频搜索（B 站公开内容代理）
export const Videos = {
  search: (params) => api.get('/api/videos/search', { params }),
  topics: () => api.get('/api/videos/topics')
}

export const Upload = {
  // file: File 对象；移动端 input 加 capture 属性即可调起拍照
  upload: (file) => {
    const fd = new FormData()
    fd.append('file', file)
    return api.post('/api/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
  }
}
