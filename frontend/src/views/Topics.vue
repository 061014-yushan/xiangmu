<template>
  <div class="topics-page">
    <div class="topics-hero">
      <div class="topics-hero-ico">🧭</div>
      <div>
        <h2>守护驿站</h2>
        <p>毛孩之家面向所有需要帮助的宠物，设有街角守望、宠爱接力、异宠守护三大专题；领养窗口再按「流浪领养 / 转让领养」分类，方便你快速找到想帮助的毛孩并直接联系。</p>
      </div>
    </div>

    <!-- 三个守护专题：街角守望 / 宠爱接力 / 异宠守护 -->
    <div class="topic-grid">
      <button v-for="t in TOPIC_LIST" :key="t.key" type="button"
              class="topic-card" :class="[t.cls, { on: topic === t.key, 'has-img': topicImages(t).length }]"
              @click="setTopic(t.key)">
        <template v-if="topicImages(t).length">
          <TopicBackdrop :images="topicImages(t)" img-class="topic-card-bg" :alt="t.label" :pos="t.pos" />
          <span class="topic-card-shade"></span>
        </template>
        <span v-else class="topic-ico">{{ t.ico }}</span>
        <span class="topic-main">
          <b>{{ t.label }}</b>
          <em>{{ t.examples }}</em>
          <span>{{ t.desc }}</span>
        </span>
        <span class="topic-n">{{ counts[t.key] || 0 }} 只</span>
      </button>
    </div>

    <!-- 领养方式分类：流浪领养 / 转让领养 -->
    <div class="adopt-bar card">
      <div class="adopt-seg">
        <button type="button" :class="{ on: adoption === '' }" @click="setAdoption('')">全部领养</button>
        <button v-for="a in ADOPTION_LIST" :key="a.key" type="button"
                :class="[a.cls, { on: adoption === a.key }]" @click="setAdoption(a.key)">
          {{ a.ico }} {{ a.label }}
        </button>
      </div>
      <p class="adopt-tip">{{ adoptTip }}</p>
    </div>

    <div class="toolbar">
      <input v-model="q.keyword" placeholder="搜索名称 / 地点 / 描述" style="max-width:240px" @keyup.enter="search" />
      <select v-model="q.type" style="max-width:120px" @change="search">
        <option value="">全部类型</option><option value="cat">猫</option><option value="dog">狗</option><option value="other">其他</option>
      </select>
      <button class="btn" @click="search">查询</button>
      <router-link :to="'/updates?topic=' + topic" class="btn ghost sm" style="margin-left:auto">
        📔 看「{{ TOPICS[topic].label }}」毛孩日记 →
      </router-link>
    </div>

    <div v-if="loading" class="empty">加载中...</div>
    <EmptyState v-else-if="!list.length" :text="`「${TOPICS[topic].label}」下暂时没有符合条件的毛孩`" />
    <div v-else class="grid">
      <AnimalCard v-for="a in list" :key="a.id" :animal="a" />
    </div>
    <Pagination v-if="total > q.pageSize" v-model:page="q.page" :page-size="q.pageSize" :total="total" />
  </div>
</template>
<script setup>
import { reactive, ref, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Animals } from '@/api'
import AnimalCard from '@/components/AnimalCard.vue'
import Pagination from '@/components/Pagination.vue'
import EmptyState from '@/components/EmptyState.vue'
import TopicBackdrop from '@/components/TopicBackdrop.vue'
import { TOPICS, TOPIC_LIST, ADOPTION_TYPES, ADOPTION_LIST, topicImages } from '@/utils/topics'
import { toast } from '@/utils/toast'

const route = useRoute()
const router = useRouter()
const pickTopic = (t) => (TOPICS[t] ? t : 'stray')
const pickAdoption = (a) => (ADOPTION_TYPES[a] ? a : '')
const topic = ref(pickTopic(route.query.topic))
const adoption = ref(pickAdoption(route.query.adoption_type))
const counts = ref({ stray: 0, home: 0, exotic: 0 })
const q = reactive({ keyword: '', type: '', page: 1, pageSize: 9 })
const list = ref([]), total = ref(0), loading = ref(true)

const adoptTip = computed(() => {
  if (adoption.value) return ADOPTION_TYPES[adoption.value].desc
  return '「流浪领养」可在线提交领养申请；「转让领养」由原主人直接对接，详情页与卡片上会展示联系方式。'
})

async function loadSummary() {
  try { counts.value = (await Animals.summary()).data.topics } catch { /* 静默 */ }
}
async function load() {
  loading.value = true
  try {
    const d = (await Animals.list({
      topic: topic.value,
      adoption_type: adoption.value || undefined,
      keyword: q.keyword || undefined,
      type: q.type || undefined,
      page: q.page, pageSize: q.pageSize
    })).data
    list.value = d.list; total.value = d.total
  } catch (e) { toast(e.message); list.value = []; total.value = 0 } finally { loading.value = false }
}
function search() { q.page = 1; load() }
function syncQuery() {
  router.replace({ query: { ...route.query, topic: topic.value, adoption_type: adoption.value || undefined } })
}
function setTopic(t) { if (topic.value === t) return; topic.value = t; q.page = 1; syncQuery(); load() }
function setAdoption(a) { if (adoption.value === a) return; adoption.value = a; q.page = 1; syncQuery(); load() }
watch(() => q.page, load)
watch(() => route.query, (nq) => {
  const t = pickTopic(nq.topic), a = pickAdoption(nq.adoption_type)
  if (t !== topic.value || a !== adoption.value) {
    topic.value = t; adoption.value = a; q.page = 1; load()
  }
})
onMounted(() => { load(); loadSummary() })
</script>
