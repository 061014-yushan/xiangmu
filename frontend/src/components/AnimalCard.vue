<template>
  <router-link :to="`/animals/${animal.id}`" class="card animal-card" style="display:flex;text-decoration:none;color:inherit">
    <div class="cover">
      <img v-if="animal.cover_image && imgOk" :src="animal.cover_image" :alt="animal.name" @error="imgOk = false" />
      <span v-else>{{ animalTypeEmoji(animal.type, animal.topic) }}</span>
    </div>
    <div class="body">
      <div class="title">
        <h3>{{ animal.name }}</h3>
        <StatusTag :status="animal.status" />
      </div>
      <div class="ac-tags">
        <span class="chip topic" :class="animal.topic || 'stray'">{{ TOPICS[animal.topic || 'stray'].ico }} {{ topicLabel(animal.topic) }}</span>
        <span class="chip adopt" :class="animal.adoption_type || 'stray'">{{ adoptionLabel(animal.adoption_type) }}</span>
      </div>
      <div class="loc">{{ animalTypeText(animal.type) }} · {{ animal.found_location || '地点未登记' }}</div>
      <div class="desc">{{ animal.description || '暂无描述' }}</div>
      <div v-if="animal.adoption_type === 'transfer' && animal.transfer_contact" class="ac-contact">
        📞 {{ animal.transfer_contact }}
      </div>
      <div class="foot">
        <span class="small muted">{{ animal.pending_count > 0 ? animal.pending_count + ' 人申请中' : '—' }}</span>
        <span class="small ac-cta" :class="{ primary: animal.status === 'available' && animal.adoption_type !== 'transfer' }">
          {{ animal.status === 'available' ? (animal.adoption_type === 'transfer' ? '联系转让 →' : '申请领养 →') : '查看详情 →' }}
        </span>
      </div>
    </div>
  </router-link>
</template>
<script setup>
import { ref } from 'vue'
import StatusTag from './StatusTag.vue'
import { TOPICS, topicLabel, adoptionLabel, animalTypeText, animalTypeEmoji } from '@/utils/topics'
defineProps({ animal: { type: Object, required: true } })
const imgOk = ref(true)
</script>
