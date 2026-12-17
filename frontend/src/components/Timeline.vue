<template>
  <ul class="timeline">
    <li v-for="t in items" :key="t.id || t.created_at">
      <div class="t">{{ t.action }}<span v-if="t.rescuer" class="muted small"> · {{ t.rescuer }}</span></div>
      <div class="d">{{ t.description || '' }}</div>
      <div class="d">{{ t.created_at }}</div>
    </li>
  </ul>
</template>
<script setup>
defineProps({ items: { type: Array, default: () => [] } })
</script>
