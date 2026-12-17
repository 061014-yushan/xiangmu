<template>
  <div class="layout">
    <header class="topbar">
      <div class="topbar-inner">
        <router-link to="/" class="brand">
          <span class="logo">🐾</span>
          <span>毛孩之家<em> · 救助领养</em></span>
        </router-link>
        <nav class="nav">
          <router-link to="/">首页</router-link>
          <router-link to="/community">社区</router-link>
          <router-link to="/updates">毛孩日记</router-link>
          <router-link v-if="auth.isLoggedIn" to="/my/applications">我的申请</router-link>
          <router-link v-if="auth.isLoggedIn" to="/rescues/new">救助登记</router-link>
          <template v-if="['volunteer', 'admin'].includes(auth.role)">
            <router-link to="/rescues">我的救助</router-link>
            <router-link v-if="auth.role === 'volunteer'" to="/admin/followups">回访</router-link>
          </template>
          <template v-if="auth.role === 'admin'">
            <router-link to="/admin/animals">动物档案</router-link>
            <router-link to="/admin/adoptions">领养审核</router-link>
            <router-link to="/admin/followups">回访管理</router-link>
            <router-link to="/admin/dashboard">统计看板</router-link>
            <router-link to="/admin/users">用户管理</router-link>
          </template>
        </nav>
        <div class="userbox">
          <template v-if="auth.isLoggedIn">
            <span class="avatar">{{ (auth.user?.name || 'U').slice(0, 1) }}</span>
            <span class="uname">{{ auth.user?.name }}</span>
            <span v-if="auth.user?.verified" class="badge-verified">✓ 已实名</span>
            <router-link v-else to="/verify" class="badge-unverified">去实名</router-link>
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
    <footer class="footer">社区流浪宠物救助与领养协同平台 · 让每一次救助都被记录，让每一只毛孩都有家</footer>
  </div>
</template>
<script setup>
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
const auth = useAuthStore()
const router = useRouter()
function logout() { auth.logout(); router.push('/') }
</script>
