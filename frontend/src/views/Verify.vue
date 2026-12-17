<template>
  <div class="auth-wrap">
    <div class="card auth-card">
      <div class="logo-big">🛡️</div>
      <h1>实名认证</h1>
      <p class="sub">社区内容涉及流浪宠物的生命安全，为保障救助与领养信息真实可靠，发布前需完成实名认证</p>

      <div v-if="auth.verified" class="alert ok" style="justify-content:center;margin-top:16px">
        ✓ 你已完成实名认证
      </div>
      <div v-if="auth.verified" style="text-align:center;margin-top:14px">
        <button class="btn" style="width:auto" @click="router.push(backTo())">继续之前的操作 →</button>
      </div>

      <form v-else @submit.prevent="submit">
        <label>真实姓名</label>
        <input v-model.trim="form.realName" maxlength="30" placeholder="与身份证一致的姓名" required />
        <label>身份证号</label>
        <input v-model.trim="form.idCard" maxlength="18" placeholder="18 位身份证号码" required />
        <p v-if="idErr" class="small" style="color:var(--danger);margin:4px 0 0">{{ idErr }}</p>
        <button class="btn" type="submit" :disabled="busy">
          {{ busy ? '核验中…' : '提交认证' }}
        </button>
      </form>

      <p class="hint">
        · 认证信息仅用于身份核验，不会在社区展示<br />
        · 每账号仅可认证一次，请确保信息真实准确
      </p>
      <p class="switch"><router-link to="/community">← 返回社区</router-link></p>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { Auth } from '@/api'
import { toast } from '@/utils/toast'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
// 认证完成后回到来源页（如救助登记），默认回社区
const backTo = () => route.query.redirect || '/community'
const form = ref({ realName: '', idCard: '' })
const busy = ref(false)
const idErr = ref('')

// 与后端一致的 18 位身份证校验（GB 11643-1999 校验码）
function checkId() {
  const id = form.value.idCard
  if (!id) { idErr.value = ''; return true }
  if (!/^\d{17}[\dXx]$/.test(id)) { idErr.value = '请输入 18 位身份证号'; return false }
  const w = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]
  const codes = '10X98765432'
  let sum = 0
  for (let i = 0; i < 17; i++) sum += Number(id[i]) * w[i]
  if (codes[sum % 11] !== id[17].toUpperCase()) { idErr.value = '身份证号码校验位不正确'; return false }
  idErr.value = ''
  return true
}

async function submit() {
  if (!form.value.realName) { idErr.value = '请填写真实姓名'; return }
  if (!checkId()) return
  busy.value = true
  try {
    await Auth.verify(form.value)
    // 本地直接置位，不依赖 me()（避免 token 异常时拿不到实名状态导致"死循环"）
    const next = { ...(auth.user || {}), verified: true }
    auth.user = next
    localStorage.setItem('user', JSON.stringify(next))
    toast('实名认证成功', 'ok')
    router.push(backTo())
  } catch { /* toast 统一提示 */ }
  busy.value = false
}
</script>
