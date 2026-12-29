<template>
  <router-view />
  <!-- 换页时的空白过渡页：让用户明确知道正在跳转到新页面 -->
  <transition name="pt-fade">
    <div v-if="pageLoading" class="page-transition" role="status" aria-live="polite" aria-busy="true">
      <div class="pt-inner">
        <span class="pt-paw">🐾</span>
        <span class="pt-text">页面跳转中…</span>
      </div>
    </div>
  </transition>
  <div class="toasts">
    <div v-for="t in toasts" :key="t.id" class="toast" :class="t.type">{{ t.msg }}</div>
  </div>
</template>
<script setup>
import { toasts } from '@/utils/toast'
import { pageLoading } from '@/utils/pageTransition'
</script>
