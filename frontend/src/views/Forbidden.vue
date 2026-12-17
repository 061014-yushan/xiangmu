<template>
  <div style="min-height:calc(100vh - 200px);display:grid;place-items:center;padding:24px 16px">
    <div class="card" style="max-width:520px;padding:38px 32px;text-align:center">
      <!-- 未实名用户：实名引导（去实名 / 暂不认证） -->
      <template v-if="auth.isLoggedIn && !auth.verified && !roleMismatch">
        <div style="font-size:48px">🛡️</div>
        <h2 style="margin:10px 0 8px">需要先实名认证</h2>
        <p class="muted" style="margin:0">该操作涉及动物的生命安全，请先完成实名认证。<br/>未实名也可以浏览社区内容，实名后即可发帖、评论和登记救助。</p>
        <div style="display:flex;gap:12px;justify-content:center;margin-top:22px">
          <router-link :to="verifyTo" class="btn">去实名</router-link>
          <router-link to="/community" class="btn ghost">暂不认证</router-link>
        </div>
      </template>
      <!-- 角色不符：把原因、当前账号、所需身份说清楚 -->
      <template v-else>
        <div style="font-size:48px">⛔</div>
        <h2 style="margin:10px 0 8px">无访问权限</h2>
        <p class="muted" style="margin:0">你没有权限访问该页面。</p>
        <div v-if="roleMismatch || auth.isLoggedIn" class="why-box">
          <p v-if="redirect"><span>你访问的页面</span><b>{{ pageName }}</b></p>
          <p v-if="roleMismatch"><span>需要的身份</span><b>{{ needNames }}</b></p>
          <p v-if="auth.isLoggedIn"><span>当前账号</span><b>{{ auth.user?.name || auth.user?.username }}（{{ ROLE[auth.role] || auth.role || '游客' }}）</b></p>
          <p class="why-tip">该页面仅对特定身份开放，可返回首页，或换一个有权限的账号登录后再访问。</p>
        </div>
        <div v-else class="why-box"><p class="why-tip">该页面需要登录后才能访问。</p></div>
        <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-top:22px">
          <router-link to="/" class="btn">返回首页</router-link>
          <button v-if="redirect" class="btn ghost" @click="goBack">返回上一页</button>
          <button class="btn ghost" @click="switchAccount">{{ auth.isLoggedIn ? '切换账号' : '去登录' }}</button>
        </div>
      </template>
    </div>
  </div>
</template>
<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { ROLE } from '@/utils/labels'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const redirect = computed(() => typeof route.query.redirect === 'string' ? route.query.redirect : '')
const roleMismatch = computed(() => !!route.query.need)
const needNames = computed(() => String(route.query.need || '').split(',')
  .map(r => ROLE[r] || r).filter(Boolean).join(' / '))

const PAGE_NAMES = {
  '/admin/animals': '动物档案管理', '/admin/adoptions': '领养审核',
  '/admin/followups': '回访管理', '/admin/dashboard': '统计看板',
  '/admin/users': '用户管理', '/admin/org-certs': '机构认证审核',
  '/verify': '实名认证', '/my/applications': '我的申请', '/rescues': '我的救助'
}
const pageName = computed(() => {
  const p = redirect.value.split('?')[0]
  return PAGE_NAMES[p] || p || '该页面'
})

// 带来源页跳转，实名完成后可回原操作页
const verifyTo = computed(() => {
  const r = redirect.value
  return r ? { path: '/verify', query: { redirect: r } } : '/verify'
})
function goBack() { if (window.history.length > 1) router.back(); else router.push('/') }
function switchAccount() {
  auth.logout()
  router.push({ path: '/login', query: redirect.value ? { redirect: redirect.value } : {} })
}
</script>
<style scoped>
.why-box { margin: 18px auto 0; max-width: 420px; text-align: left; background: #f7f9fa; border: 1px solid var(--line); border-radius: var(--radius-sm); padding: 12px 16px; }
.why-box p { margin: 0 0 6px; font-size: 13.5px; }
.why-box p span { display: inline-block; width: 88px; color: var(--muted); }
.why-box p b { font-weight: 700; }
.why-box .why-tip { margin: 10px 0 0; padding-top: 9px; border-top: 1px dashed var(--line); color: var(--muted); font-size: 12.5px; line-height: 1.7; }
</style>
