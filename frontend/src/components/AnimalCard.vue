<template>
  <router-link :to="`/animals/${animal.id}`" class="card animal-card" style="display:flex;text-decoration:none;color:inherit">
    <div class="cover">
      <img v-if="animal.cover_image && imgOk" :src="animal.cover_image" :alt="animal.name" @error="imgOk = false" />
      <span v-else>{{ animal.type === 'dog' ? '🐶' : animal.type === 'cat' ? '🐱' : '🐾' }}</span>
    </div>
    <div class="body">
      <div class="title">
        <h3>{{ animal.name }}</h3>
        <StatusTag :status="animal.status" />
      </div>
      <div class="loc">{{ animal.type === 'dog' ? '狗' : '猫' }} · {{ animal.found_location || '地点未登记' }}</div>
      <div class="desc">{{ animal.description || '暂无描述' }}</div>
      <div class="foot">
        <span class="small muted">{{ animal.pending_count > 0 ? animal.pending_count + ' 人申请中' : '—' }}</span>
        <span class="small" style="color:var(--brand)">查看详情 →</span>
      </div>
    </div>
  </router-link>
</template>
<script setup>
import { ref } from 'vue'
import StatusTag from './StatusTag.vue'
defineProps({ animal: { type: Object, required: true } })
const imgOk = ref(true)
</script>
