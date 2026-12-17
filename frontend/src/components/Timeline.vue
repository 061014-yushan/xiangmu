<template>
  <ul class="timeline">
    <li v-for="t in items" :key="t.id || t.created_at">
      <div class="t">{{ t.action }}<span v-if="t.rescuer" class="muted small"> · {{ t.rescuer }}</span></div>
      <div class="d">{{ t.description || '' }}</div>
      <img v-if="t.image_path" :src="t.image_path" class="tl-img" alt="现场照片" @click="viewer = t.image_path" />
      <div class="d">{{ t.created_at }}</div>
    </li>
  </ul>
  <div v-if="viewer" class="img-viewer" @click="viewer = ''"><img :src="viewer" /></div>
</template>
<script setup>
import { ref } from 'vue'
defineProps({ items: { type: Array, default: () => [] } })
const viewer = ref('')
</script>
