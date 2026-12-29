<template>
  <div class="layout">
    <header class="topbar">
      <div class="topbar-inner">
        <router-link to="/" class="brand">
          <span class="logo">🐾</span>
          <span>毛孩之家<em> · 救助领养</em></span>
        </router-link>
        <!-- 首页 / 社区 / 消息 / 守护驿站在底部栏目已有入口，顶部不再重复 -->
        <nav class="nav">
          <div class="nav-row">
            <router-link to="/activities" :class="{ active: navOn('/activities') }">爱心活动</router-link>
            <router-link to="/videos" :class="{ active: navOn('/videos') }">守护课堂</router-link>
            <template v-if="auth.role === 'volunteer'">
              <router-link to="/admin/followups" :class="{ active: navOn('/admin/followups') }">回访</router-link>
            </template>
            <template v-if="auth.role === 'admin'">
              <router-link to="/admin/animals" :class="{ active: navOn('/admin/animals') }">动物档案</router-link>
              <router-link to="/admin/adoptions" :class="{ active: navOn('/admin/adoptions') }">领养审核</router-link>
              <router-link to="/admin/followups" :class="{ active: navOn('/admin/followups') }">回访管理</router-link>
              <router-link to="/admin/dashboard" :class="{ active: navOn('/admin/dashboard') }">统计看板</router-link>
              <router-link to="/admin/users" :class="{ active: navOn('/admin/users') }">用户管理</router-link>
              <router-link to="/admin/org-certs" :class="{ active: navOn('/admin/org-certs') }">机构认证审核</router-link>
            </template>
          </div>
        </nav>
        <div class="userbox">
          <template v-if="auth.isLoggedIn">
            <router-link :to="'/users/' + auth.user?.id" class="userbox-me" title="我的主页">
              <span class="avatar">
                <img v-if="auth.user?.avatar" :src="assetUrl(auth.user.avatar)" :alt="auth.user.name" />
                <template v-else>{{ (auth.user?.name || 'U').slice(0, 1) }}</template>
              </span>
              <span class="uname">{{ auth.user?.name }}</span>
            </router-link>
            <span v-if="auth.user?.verified" class="badge-verified">✓ 已实名</span>
            <router-link v-else to="/verify" class="badge-unverified">去实名</router-link>
            <span v-if="auth.orgVerified" class="badge-org" :title="auth.orgName">🏥 认证机构</span>
            <button class="btn ghost sm" @click="logout">退出</button>
          </template>
          <template v-else>
            <router-link to="/login" class="btn ghost sm">登录</router-link>
            <router-link to="/register" class="btn sm">注册</router-link>
          </template>
        </div>
      </div>
    </header>
    <main class="main">
      <!-- 除首页外，每个页面都有统一返回键（返回上一页；无历史时回首页） -->
      <div v-if="route.path !== '/'" class="back-bar">
        <button type="button" class="back-btn" @click="goBack">← 返回</button>
        <span class="back-title">{{ pageTitle }}</span>
      </div>
      <router-view />
    </main>
    <footer class="footer">毛孩之家 · 宠物救助与领养平台</footer>
    <TabBar />
  </div>
</template>
<script setup>
import { computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import TabBar from '@/components/TabBar.vue'
import { useAuthStore } from '@/stores/auth'
import { useMessageStore } from '@/stores/messages'
import { assetUrl } from '@/utils/assets'
const auth = useAuthStore()
const msg = useMessageStore()
const route = useRoute()
const router = useRouter()

// 登录后轮询私信未读数（导航「消息」角标）；退出登录时停止并清零
onMounted(() => { if (auth.isLoggedIn) msg.startPolling(); else msg.setUnread(0) })
onBeforeUnmount(() => msg.stopPolling())
watch(() => auth.token, (t) => {
  if (t) msg.startPolling()
  else { msg.stopPolling(); msg.setUnread(0) }
})
watch(() => route.fullPath, () => { if (auth.isLoggedIn) msg.refresh() })
// 当前栏目高亮：详情页归属到对应栏目，避免「我的救助」与「救助登记」同时亮
function navOn(p) {
  const path = route.path
  if (p === '/') return path === '/' || path.startsWith('/animals/')
  if (p === '/rescues') return path === '/rescues'
  return path === p || path.startsWith(p + '/')
}
function logout() { auth.logout(); router.push('/') }

// 统一返回：有站内上一页记录就返回上一页（可一直逐级返回到首页）；直接打开深链时回首页
function goBack() {
  // 注意：vue-router 写的 history.state.back 是不带 base 的站内路径（如 /topics?topic=stray）
  const back = window.history.state?.back
  if (typeof back === 'string' && back.startsWith('/')) router.back()
  else router.push('/')
}
const PAGE_TITLES = {
  detail: '毛孩档案', community: '宠物社区', 'post-detail': '帖子详情',
  messages: '消息', topics: '守护驿站', videos: '守护课堂',
  activities: '爱心活动', 'activity-detail': '活动详情', 'user-profile': '个人主页',
  verify: '实名认证', 'my-applications': '我的申请', 'my-rescues': '我的救助',
  'rescue-new': '救助登记', 'admin-animals': '动物档案管理', 'admin-adoptions': '领养审核',
  'admin-followups': '回访管理', 'admin-dashboard': '统计看板',
  'admin-users': '用户管理', 'admin-org-certs': '机构认证审核'
}
const pageTitle = computed(() => PAGE_TITLES[route.name] || '毛孩之家')
</script>
