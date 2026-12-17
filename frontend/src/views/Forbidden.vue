<template>
  <div style="min-height:calc(100vh - 200px);display:grid;place-items:center;padding:24px 16px">
    <div class="card" style="max-width:480px;padding:38px 32px;text-align:center">
      <!-- 未实名用户：实名引导（去实名 / 暂不认证） -->
      <template v-if="auth.isLoggedIn && !auth.verified">
        <div style="font-size:48px">🛡️</div>
        <h2 style="margin:10px 0 8px">需要先实名认证</h2>
        <p class="muted" style="margin:0">该操作涉及流浪宠物的生命安全，请先完成实名认证。<br/>未实名也可以浏览社区内容，实名后即可发帖、评论和登记救助。</p>
        <div style="display:flex;gap:12px;justify-content:center;margin-top:22px">
          <router-link :to="verifyTo" class="btn">去实名</router-link>
          <router-link to="/community" class="btn ghost">暂不认证</router-link>
        </div>
      </template>
      <!-- 已登录未实名但直接访问 /403，或其他角色不符 -->
      <template v-else>
        <div style="font-size:48px">⛔</div>
        <h2 style="margin:10px 0 8px">无访问权限</h2>
        <p class="muted" style="margin:0">你没有权限访问该页面。</p>
        <router-link to="/" class="btn" style="margin-top:22px">返回首页</router-link>
      </template>
    </div>
  </div>
</template>
<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
const auth = useAuthStore()
const route = useRoute()
// 带来源页跳转，实名完成后可回原操作页
const verifyTo = computed(() => {
  const r = route.query.redirect
  return r ? { path: '/verify', query: { redirect: r } } : '/verify'
})
</script>
