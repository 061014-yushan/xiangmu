<template>
  <div class="auth-wrap"><div class="card auth-card">
    <h1>注册账号</h1>
    <p class="sub">选择你的身份加入救助网络</p>
    <form @submit.prevent="onSubmit" novalidate>
      <label>用户名</label><input v-model="f.username" placeholder="登录用户名" />
      <label>姓名</label><input v-model="f.name" placeholder="真实姓名或昵称" />
      <label>手机号 *</label><input v-model="f.phone" maxlength="11" required placeholder="用于救助联系，必填" />
      <label>身份</label>
      <select v-model="f.role">
        <option value="user">居民 / 领养人</option>
        <option value="volunteer">志愿者</option>
      </select>
      <label>密码</label><PasswordField v-model="f.password" autocomplete="new-password" placeholder="至少 6 位" />
      <div class="reg-verify">
        <p class="reg-verify-tip">🛡️ 已实名认证过？填写真实姓名 + 身份证号，系统会自动同步实名状态，<b>无需再认证一次</b>；未实名的用户填写后也可直接完成认证。留空则注册后再去实名。</p>
        <label>真实姓名（选填）</label><input v-model.trim="f.realName" maxlength="30" placeholder="与身份证一致的姓名" />
        <label>身份证号（选填）</label><input v-model.trim="f.idCard" maxlength="18" placeholder="18 位身份证号码" />
        <p v-if="idErr" class="reg-verify-err">{{ idErr }}</p>
      </div>
      <p v-if="err" class="reg-err">⚠️ {{ err }}</p>
      <button class="btn" type="submit" :disabled="loading">{{ loading ? '注册中...' : '注 册' }}</button>
    </form>
    <p class="switch">已有账号？<router-link to="/login">去登录</router-link> · <router-link to="/">← 返回首页</router-link></p>
  </div></div>
</template>
<script setup>
import { reactive, ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { toast } from '@/utils/toast'
import PasswordField from '@/components/PasswordField.vue'
const router = useRouter(), route = useRoute(), auth = useAuthStore()
const f = reactive({ username: '', name: '', phone: '', role: 'user', password: '', realName: '', idCard: '' })
const loading = ref(false)
const idErr = ref('')
const err = ref('')

// 与后端一致的 18 位身份证校验（GB 11643-1999 校验码）
function checkId() {
  const id = f.idCard
  idErr.value = ''
  if (!id && !f.realName) return true // 选填，都没填则跳过
  if (!f.realName) { idErr.value = '填写身份证时请同时填写真实姓名'; return false }
  if (!/^\d{17}[\dXx]$/.test(id)) { idErr.value = '请输入 18 位身份证号'; return false }
  const w = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]
  const codes = '10X98765432'
  let sum = 0
  for (let i = 0; i < 17; i++) sum += Number(id[i]) * w[i]
  if (codes[sum % 11] !== id[17].toUpperCase()) { idErr.value = '身份证号码校验位不正确'; return false }
  return true
}

async function onSubmit() {
  err.value = ''
  if (!f.username || !f.name || !f.phone || !f.password) { err.value = '请填写用户名、姓名、手机号和密码'; return }
  if (!/^1[3-9]\d{9}$/.test(f.phone)) { err.value = '手机号格式不正确，请输入 11 位手机号'; return }
  if (!checkId()) { err.value = idErr.value || '身份证信息有误'; return }
  loading.value = true
  try {
    // 已实名（含身份证已实名自动同步）→ 直接回首页/来源页；否则进入实名认证页
    const u = await auth.register({ ...f })
    const redirect = route.query.redirect || ''
    if (u?.verified) {
      toast('注册成功，已同步实名状态', 'ok')
      router.replace(redirect || '/')
    } else {
      toast('注册成功，请完成实名认证', 'ok')
      router.replace({ path: '/verify', query: redirect ? { redirect } : {} })
    }
  } catch (e) {
    err.value = e.message || '注册失败，请稍后再试'
  } finally { loading.value = false }
}
</script>
