<template>
  <div class="empty">
    <div class="ico">{{ icon }}</div>
    <p>{{ text }}</p>
  </div>
</template>
<script setup>
defineProps({ text: { type: String, default: '暂无数据' }, icon: { type: String, default: '🐾' } })
</script>
