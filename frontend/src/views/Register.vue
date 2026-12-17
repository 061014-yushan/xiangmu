<template>
  <div class="auth-wrap"><div class="card auth-card">
    <h1>注册账号</h1>
    <p class="sub">选择你的身份加入救助网络</p>
    <form @submit.prevent="onSubmit">
      <label>用户名</label><input v-model="f.username" placeholder="登录用户名" />
      <label>姓名</label><input v-model="f.name" placeholder="真实姓名或昵称" />
      <label>手机号 *</label><input v-model="f.phone" maxlength="11" required placeholder="用于救助联系，必填" />
      <label>身份</label>
      <select v-model="f.role">
        <option value="user">居民 / 领养人</option>
        <option value="volunteer">志愿者</option>
      </select>
      <label>密码</label><input v-model="f.password" type="password" placeholder="至少 6 位" />
      <button class="btn" type="submit" :disabled="loading">{{ loading ? '注册中...' : '注 册' }}</button>
    </form>
    <p class="switch">已有账号？<router-link to="/login">去登录</router-link></p>
  </div></div>
</template>
<script setup>
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
const router = useRouter(), auth = useAuthStore()
const f = reactive({ username: '', name: '', phone: '', role: 'user', password: '' })
const loading = ref(false)
async function onSubmit() {
  if (!f.username || !f.name || !f.phone || !f.password) return alert('请填写用户名、姓名、手机号和密码')
  if (!/^1[3-9]\d{9}$/.test(f.phone)) return alert('手机号格式不正确')
  loading.value = true
  try { await auth.register({ ...f }); router.push('/verify') } // 注册成功后直接进入实名认证
  catch (e) { alert(e.message) } finally { loading.value = false }
}
</script>
