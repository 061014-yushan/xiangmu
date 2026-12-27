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
            <!-- 手机端顶部补回三大主入口（桌面端隐藏，避免与底部栏目重复） -->
            <router-link to="/" class="nav-mobile-only" :class="{ active: navOn('/') }">首页</router-link>
            <router-link to="/community" class="nav-mobile-only" :class="{ active: navOn('/community') }">社区</router-link>
            <router-link to="/topics" class="nav-mobile-only" :class="{ active: navOn('/topics') }">守护驿站</router-link>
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
          <!-- 登录后常用入口单独一行，手机端不必横滑就能看到「我的申请 / 救助登记 / 我的救助」 -->
          <div v-if="auth.isLoggedIn" class="nav-row nav-user">
            <router-link to="/my/applications" :class="{ active: navOn('/my/applications') }">我的申请</router-link>
            <router-link to="/rescues/new" :class="{ active: navOn('/rescues/new') }">救助登记</router-link>
            <router-link to="/rescues" :class="{ active: navOn('/rescues') }">我的救助</router-link>
          </div>
        </nav>
        <div class="userbox">
          <template v-if="auth.isLoggedIn">
            <router-link :to="'/users/' + auth.user?.id" class="userbox-me" title="我的主页">
              <span class="avatar">{{ (auth.user?.name || 'U').slice(0, 1) }}</span>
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
    <main class="main"><router-view /></main>
    <footer class="footer">毛孩之家 · 宠物救助与领养平台 · 守护专题：街角守望 / 宠爱接力 / 异宠守护<br/>让每一次救助都被记录，让每一只毛孩都有家</footer>
    <TabBar />
  </div>
</template>
<script setup>
import { onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import TabBar from '@/components/TabBar.vue'
import { useAuthStore } from '@/stores/auth'
import { useMessageStore } from '@/stores/messages'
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
</script>
