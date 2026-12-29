import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { toast, toasts } from '@/utils/toast'
import { pageLoading, startPageLoading, stopPageLoading } from '@/utils/pageTransition'
import Layout from '@/components/Layout.vue'

const routes = [
  { path: '/login', name: 'login', component: () => import('@/views/Login.vue'), meta: { public: true } },
  { path: '/register', name: 'register', component: () => import('@/views/Register.vue'), meta: { public: true } },
  {
    path: '/', component: Layout, children: [
      { path: '', name: 'home', component: () => import('@/views/Home.vue'), meta: { public: true } },
      { path: 'animals/:id', name: 'detail', component: () => import('@/views/AnimalDetail.vue'), meta: { public: true } },
      { path: 'community', name: 'community', component: () => import('@/views/Community.vue'), meta: { public: true } },
      { path: 'community/:id', name: 'post-detail', component: () => import('@/views/PostDetail.vue'), meta: { public: true } },
      { path: 'messages', name: 'messages', component: () => import('@/views/Messages.vue'), meta: { roles: ['user', 'volunteer', 'admin'] } },
      { path: 'topics', name: 'topics', component: () => import('@/views/Topics.vue'), meta: { public: true } },
      // 毛孩日记已并入「守护驿站 · 救助日记」，旧链接重定向兼容
      { path: 'updates', redirect: (to) => ({ path: '/topics', query: { ...to.query, tab: 'diary', dtab: to.query.source === 'adopter' ? 'adopter' : (to.query.dtab || undefined) } }) },
      { path: 'videos', name: 'videos', component: () => import('@/views/Videos.vue'), meta: { public: true } },
      { path: 'activities', name: 'activities', component: () => import('@/views/Activities.vue'), meta: { public: true } },
      { path: 'activities/:id', name: 'activity-detail', component: () => import('@/views/ActivityDetail.vue'), meta: { public: true } },
      { path: 'users/:id', name: 'user-profile', component: () => import('@/views/UserProfile.vue'), meta: { public: true } },
      // 底部栏目「我的」统一入口：已登录落到自己的主页，未登录回登录页
      {
        path: 'me', name: 'me',
        redirect: () => {
          const auth = useAuthStore()
          return auth.isLoggedIn && auth.user?.id ? `/users/${auth.user.id}` : { path: '/login', query: { redirect: '/me' } }
        }
      },
      { path: 'verify', name: 'verify', component: () => import('@/views/Verify.vue'), meta: { roles: ['user', 'volunteer', 'admin'] } },
      // 有无登录都可查看；未登录仅在实际提交登记 / 操作记录时提示先登录
      { path: 'my/applications', name: 'my-applications', component: () => import('@/views/MyApplications.vue'), meta: { public: true } },
      { path: 'rescues', name: 'my-rescues', component: () => import('@/views/MyRescues.vue'), meta: { public: true } },
      { path: 'rescues/new', name: 'rescue-new', component: () => import('@/views/RescueNew.vue'), meta: { public: true } },
      { path: 'admin/animals', name: 'admin-animals', component: () => import('@/views/admin/Animals.vue'), meta: { roles: ['admin'] } },
      { path: 'admin/adoptions', name: 'admin-adoptions', component: () => import('@/views/admin/Adoptions.vue'), meta: { roles: ['admin'] } },
      { path: 'admin/followups', name: 'admin-followups', component: () => import('@/views/admin/Followups.vue'), meta: { roles: ['admin', 'volunteer'] } },
      { path: 'admin/dashboard', name: 'admin-dashboard', component: () => import('@/views/admin/Dashboard.vue'), meta: { roles: ['admin'] } },
      { path: 'admin/users', name: 'admin-users', component: () => import('@/views/admin/Users.vue'), meta: { roles: ['admin'] } },
      { path: 'admin/org-certs', name: 'admin-org-certs', component: () => import('@/views/admin/OrgCerts.vue'), meta: { roles: ['admin'] } }
    ]
  },
  { path: '/403', name: 'forbidden', component: () => import('@/views/Forbidden.vue'), meta: { public: true } },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

const router = createRouter({ history: createWebHistory(import.meta.env.BASE_URL), routes })

// 跨页面跳转时先显示空白过渡页；同一页面内（仅 query/hash 变化，如切换筛选、标签）不显示
router.beforeEach((to, from) => {
  if (from.matched.length && to.path !== from.path) startPageLoading()
  return true
})
router.afterEach((to, from, failure) => {
  if (pageLoading.value) stopPageLoading(failure ? 0 : 380)
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  if (auth.token && !auth.user) { try { await auth.me() } catch { auth.logout() } }
  if (!to.meta.public) {
    if (!auth.token) {
      if (!toasts.some((t) => t.msg === '请先登录后再进行此操作')) toast('请先登录后再进行此操作')
      return { path: '/login', query: { redirect: to.fullPath } }
    }
    if (!auth.user) { auth.logout(); return { path: '/login' } }
  }
  if (to.meta.roles && !to.meta.roles.includes(auth.role))
    return { path: '/403', query: { redirect: to.fullPath, need: to.meta.roles.join(',') } }
  return true
})

// 部署更新后旧页面标签可能引用了已下线的 chunk：自动整页刷新到目标地址，避免白屏
router.onError((err, to) => {
  if (pageLoading.value) stopPageLoading(0)
  const msg = String((err && err.message) || err || '')
  if (/Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|error loading dynamically imported module/i.test(msg)) {
    window.location.assign(to && to.fullPath ? to.fullPath : window.location.href)
  }
})

export default router
