<template>
  <div v-if="a" class="act-detail">
    <div class="act-crumb">
      <router-link to="/activities">← 全部爱心活动</router-link>
      <span class="muted small">/ {{ a.category }}</span>
    </div>

    <div class="card act-article">
      <div v-if="covers.length" class="act-detail-cover">
      <ActivityCover :covers="covers" @open="viewer = $event" />
    </div>
      <div class="act-article-body">
        <div class="act-tags">
          <span class="chip">{{ a.category }}</span>
          <span class="tag" :class="a.status === 'ongoing' ? 'available' : 'closed'">{{ a.status === 'ongoing' ? '进行中' : '已结束' }}</span>
          <span class="muted small">{{ fmtTime(a.created_at) }} 发布</span>
        </div>
        <h1 class="act-title">{{ a.title }}</h1>
        <p class="act-summary">{{ a.summary }}</p>

        <div class="act-facts">
          <div v-if="a.event_date"><span class="ico">🗓️</span><span>{{ a.event_date }}</span></div>
          <div v-if="a.location"><span class="ico">📍</span><span>{{ a.location }}</span></div>
          <div v-if="a.organizer"><span class="ico">🏥</span><span>{{ a.organizer }}</span></div>
          <div v-if="a.organizer_name"><span class="ico">✍️</span><span>由 <router-link :to="'/users/' + a.author_id">{{ a.organizer_name }}</router-link> 发布</span></div>
        </div>

        <div class="act-content">
          <p v-for="(para, i) in paragraphs" :key="i" :class="{ 'act-h': /^【.*】$/.test(para.trim()) }">{{ para }}</p>
        </div>

        <div class="act-foot">
          <span class="muted small">👀 {{ a.views }} 次阅读</span>
          <button class="act-btn" :class="{ liked }" @click="doLike">{{ liked ? '❤️' : '🤍' }} {{ a.likes }} 觉得很暖</button>
        </div>
      </div>
    </div>

    <!-- 更多活动：像推文底部的相关阅读 -->
    <div class="act-more">
      <h3>更多爱心活动</h3>
      <div class="act-more-list">
        <router-link v-for="m in more" :key="m.id" :to="`/activities/${m.id}`" class="act-more-item card">
          <img v-if="m.cover_image" :src="m.cover_image" :alt="m.title" />
          <span v-else class="act-more-emoji">🐾</span>
          <div>
            <div class="small muted">{{ m.category }} · {{ m.event_date || '长期' }}</div>
            <b>{{ m.title }}</b>
          </div>
        </router-link>
      </div>
    </div>

    <div v-if="viewer" class="img-viewer" @click="viewer = ''"><img :src="viewer" /></div>
  </div>
  <div v-else class="empty">加载中...</div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Activities } from '@/api'
import { toast } from '@/utils/toast'
import ActivityCover from '@/components/ActivityCover.vue'

const route = useRoute()
const a = ref(null)
const more = ref([])
const liked = ref(false)
const viewer = ref('')

const paragraphs = computed(() => (a.value?.content || '').split('\n').map(s => s.trim()).filter(Boolean))
const covers = computed(() => a.value?.covers?.length
  ? a.value.covers
  : (a.value?.cover_image ? [a.value.cover_image] : []))

function fmtTime(s) { return s ? String(s).slice(0, 16) : '' }

async function load() {
  a.value = null
  liked.value = false
  try {
    a.value = (await Activities.detail(route.params.id)).data
    const d = (await Activities.list({ pageSize: 6 })).data
    more.value = d.list.filter(x => x.id !== a.value.id).slice(0, 3)
    window.scrollTo({ top: 0 })
  } catch { /* 统一提示 */ }
}

async function doLike() {
  try {
    const d = (await Activities.like(a.value.id)).data
    a.value.likes = d.likes
    liked.value = true
  } catch (e) { toast(e.message) }
}

watch(() => route.params.id, load)
onMounted(load)
</script>
