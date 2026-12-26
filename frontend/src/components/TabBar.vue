<template>
  <nav class="tabbar" aria-label="底部栏目">
    <div class="tabbar-inner">
      <router-link
        v-for="t in tabs" :key="t.key"
        :to="t.to" class="tab" :class="{ active: isOn(t.key) }"
      >
        <span class="tab-ico" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
               stroke-linecap="round" stroke-linejoin="round">
            <path v-for="(d, i) in t.d" :key="i" :d="d" />
          </svg>
        </span>
        <span class="tab-txt">{{ t.label }}</span>
        <span v-if="t.key === 'messages' && msg.unread" class="tab-badge">{{ msg.unread > 99 ? '99+' : msg.unread }}</span>
      </router-link>
    </div>
  </nav>
</template>
<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useMessageStore } from '@/stores/messages'

const auth = useAuthStore()
const msg = useMessageStore()
const route = useRoute()

// 「我的」：已登录进自己的主页，未登录先登录（登录后回到 /me 再落到主页）
const mineTo = computed(() => (
  auth.isLoggedIn && auth.user?.id
    ? '/users/' + auth.user.id
    : { path: '/login', query: { redirect: '/me' } }
))

const tabs = computed(() => [
  {
    key: 'home', label: '首页', to: '/',
    d: ['M3.5 10.8 12 4l8.5 6.8V20a1 1 0 0 1-1 1h-5v-6h-5v6h-5a1 1 0 0 1-1-1z']
  },
  {
    key: 'community', label: '社区', to: '/community',
    d: [
      'M9 4.8a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4z',
      'M2.8 19.6c0-3.2 2.8-5.3 6.2-5.3s6.2 2.1 6.2 5.3',
      'M16 5.4a3 3 0 0 1 0 5.4',
      'M18.1 14.7c2 .8 3.3 2.5 3.3 4.9'
    ]
  },
  {
    key: 'topics', label: '守护驿站', to: '/topics',
    d: ['M12 20.2C9.6 18.4 3.8 14.2 3.8 9.5A4.6 4.6 0 0 1 12 6.3a4.6 4.6 0 0 1 8.2 3.2c0 4.7-5.8 8.9-8.2 10.7z']
  },
  {
    key: 'messages', label: '消息', to: '/messages',
    d: ['M4.2 4.6h15.6a1.7 1.7 0 0 1 1.7 1.7v8.5a1.7 1.7 0 0 1-1.7 1.7H10l-4.6 3.3v-3.3H4.2a1.7 1.7 0 0 1-1.7-1.7V6.3a1.7 1.7 0 0 1 1.7-1.7z']
  },
  {
    key: 'mine', label: '我的', to: mineTo.value,
    d: ['M12 4.4a3.8 3.8 0 1 1 0 7.6 3.8 3.8 0 0 1 0-7.6z', 'M4.6 20.2c0-3.6 3.3-6 7.4-6s7.4 2.4 7.4 6']
  }
])

function isOn(key) {
  const p = route.path
  if (key === 'home') return p === '/' || p.startsWith('/animals/')
  if (key === 'community') return p === '/community' || p.startsWith('/community/')
  if (key === 'topics') return p === '/topics' || p.startsWith('/updates')
  if (key === 'messages') return p === '/messages' || p.startsWith('/messages/')
  if (key === 'mine') {
    const id = auth.user?.id
    return (!!id && p === '/users/' + id) || p.startsWith('/my/') || p === '/verify' ||
      p.startsWith('/rescues') || p.startsWith('/admin/') || p === '/me'
  }
  return false
}
</script>
