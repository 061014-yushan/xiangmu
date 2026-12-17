<template>
  <router-link :to="`/activities/${item.id}`" class="card act-card">
    <div class="act-card-img">
      <ActivityCover v-if="covers.length" :covers="covers" />
      <span v-else class="act-card-emoji">🐾</span>
      <span class="act-card-status" :class="item.status">{{ item.status === 'ongoing' ? '进行中' : '已结束' }}</span>
    </div>
    <div class="act-card-body">
      <div class="act-card-meta">
        <span class="chip">{{ item.category }}</span>
        <span class="muted small">{{ String(item.created_at || '').slice(5, 10) }}</span>
      </div>
      <h3>{{ item.title }}</h3>
      <p>{{ item.summary }}</p>
      <div class="act-card-foot">
        <span class="muted small">📍 {{ item.location || '线上' }} · 👀 {{ item.views }}</span>
        <span class="act-card-link">查看详情 →</span>
      </div>
    </div>
  </router-link>
</template>
<script setup>
import { computed } from 'vue'
import ActivityCover from './ActivityCover.vue'
const props = defineProps({ item: { type: Object, required: true } })
const covers = computed(() => props.item.covers?.length
  ? props.item.covers
  : (props.item.cover_image ? [props.item.cover_image] : []))
</script>
