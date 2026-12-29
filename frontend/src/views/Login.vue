<template>
  <div class="auth-wrap"><div class="card auth-card">
    <div class="logo-big">🐾</div>
    <h1>毛孩之家</h1>
    <p class="sub">宠物救助与领养平台 · 让每一次救助都被记录</p>
    <p v-if="route.query.redirect" class="login-need">🔒 请先登录后再继续操作，登录成功后会自动返回</p>
    <form @submit.prevent="onLogin">
      <label>用户名</label><input v-model="f.username" autocomplete="username" placeholder="请输入用户名" />
      <label>密码</label><PasswordField v-model="f.password" autocomplete="current-password" placeholder="请输入密码" />
      <button class="btn" type="submit" :disabled="loading">{{ loading ? '登录中...' : '登 录' }}</button>
    </form>
    <p class="switch">还没有账号？<router-link to="/register">去注册</router-link> · <router-link to="/">← 返回首页</router-link></p>
    <div class="hint">测试账号：admin / Admin@123<br/>volunteer / Volunteer@123<br/>resident / Resident@123</div>
  </div></div>
</template>
<script setup>
import { reactive, ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import PasswordField from '@/components/PasswordField.vue'
const router = useRouter(), route = useRoute(), auth = useAuthStore()
const f = reactive({ username: '', password: '' })
const loading = ref(false)
async function onLogin() {
  loading.value = true
  try {
    const u = await auth.login(f.username, f.password)
    // 未实名 → 直接进实名认证窗口；已实名 → 回来源页/首页
    router.push(u?.verified ? (route.query.redirect || '/') : '/verify')
  }
  catch { /* 全局 toast 提示 */ } finally { loading.value = false }
}
</script>
