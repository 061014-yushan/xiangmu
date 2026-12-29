<template>
  <div class="topics-page">
    <div class="topics-hero">
      <div>
        <h2>守护驿站</h2>
        <p>按专题查看毛孩档案，或浏览救助日记。</p>
      </div>
      <div class="topics-hero-acts">
        <router-link :to="topic ? '/rescues/new?topic=' + topic : '/rescues/new'" class="btn">＋ 救助登记</router-link>
        <router-link to="/topics?status=available&adoption_type=stray" class="btn ghost">🐾 申请领养</router-link>
        <router-link to="/rescues" class="btn ghost">我的救助</router-link>
      </div>
    </div>

    <!-- 数据总览：未救助 / 已救助（救助中 · 待领养 · 已领养） -->
    <div class="guard-overview">
      <div class="guard-overview-head">
        <b>毛孩数据</b>
        <span class="muted small">
          已救助 <b class="gx">{{ rescuedCount }}</b> 只（救助中 + 待领养 + 已领养）· 未救助 <b class="gx warn">{{ statusCounts.observed || 0 }}</b> 只
          <template v-if="topic"> · 当前专题：{{ TOPICS[topic].label }}</template>
          <template v-else> · 全部专题</template>
        </span>
      </div>
      <div class="guard-stats">
        <button v-for="s in STATUS_TILES" :key="s.key" type="button" class="guard-stat" :class="[s.cls, { on: q.status === s.key }]"
                :title="`点击筛选「${s.label}」的毛孩`" @click="pickStatus(s.key)">
          <span class="guard-stat-ico">{{ s.ico }}</span>
          <span class="guard-stat-num">
            <b>{{ statusCounts[s.key] || 0 }}</b>
            <span class="guard-stat-tt">{{ s.label }}</span>
          </span>
          <em>{{ s.tip }}</em>
        </button>
      </div>
    </div>

    <!-- 守护专题：未选专题时展示全部（全部 + 三个专题）；单独选中某个专题时只展示该专题（保留「全部」以便切回） -->
    <div class="topic-grid" :class="{ 'only-one': !!topic }">
      <!-- 全部专题：最左侧卡片，点击查看所有专题的毛孩 -->
      <div role="button" tabindex="0" class="topic-card topic-card-all" :class="{ on: !topic, 'has-img': allCovers.length }"
           :title="topic ? '查看全部专题' : '当前已是全部专题'"
           @click="setTopic('')" @keydown.enter.prevent="setTopic('')" @keydown.space.prevent="setTopic('')">
        <template v-if="allCovers.length">
          <TopicBackdrop :images="allCovers" img-class="topic-card-bg" alt="全部" />
          <span class="topic-card-shade"></span>
        </template>
        <span v-else class="all-deco">🐾</span>
        <span class="topic-main">
          <b>全部</b>
          <em>全部专题</em>
          <span>街角守望 · 宠爱接力 · 异宠守护 · 其他</span>
        </span>
        <span class="topic-n">{{ allCount }} 只</span>
      </div>
      <div v-for="t in visibleTopics" :key="t.key" role="button" tabindex="0"
              class="topic-card" :class="[t.cls, { on: topic === t.key, 'has-img': topicImages(t).length }]"
              :title="topic === t.key ? '点击取消专题筛选' : `只看「${t.label}」`"
              @click="setTopic(t.key)" @keydown.enter.prevent="setTopic(t.key)" @keydown.space.prevent="setTopic(t.key)">
        <template v-if="topicImages(t).length">
          <TopicBackdrop :images="topicImages(t)" img-class="topic-card-bg" :alt="t.label" :pos="t.pos" />
          <span class="topic-card-shade"></span>
        </template>
        <span v-else class="topic-ico">{{ t.ico }}</span>
        <span class="topic-main">
          <b>{{ t.label }}</b>
          <em>{{ t.examples }}</em>
          <span>{{ t.desc }}</span>
          <router-link :to="'/rescues/new?topic=' + t.key" class="topic-reg" @click.stop>＋ 登记救助</router-link>
        </span>
        <span class="topic-n">{{ counts[t.key] || 0 }} 只</span>
      </div>
    </div>

    <!-- 主分栏：毛孩档案 / 救助日记 -->
    <div class="guard-tabs">
      <button type="button" class="guard-tab" :class="{ on: tab === 'animals' }" @click="setTab('animals')">
        <span class="guard-tab-tt">毛孩档案</span>
        <span class="guard-tab-sub">未救助 · 救助中 · 待领养 · 已领养</span>
      </button>
      <button type="button" class="guard-tab" :class="{ on: tab === 'diary' }" @click="setTab('diary')">
        <span class="guard-tab-tt">救助日记</span>
        <span class="guard-tab-sub">救助中心动态 · 领养人分享</span>
      </button>
      <button v-if="topic" type="button" class="guard-tab-reset" @click="setTopic('')">✕ 查看全部专题</button>
    </div>

    <!-- 毛孩档案：领养方式 + 搜索 + 列表 -->
    <template v-if="tab === 'animals'">
      <div class="adopt-bar card">
        <div class="adopt-seg">
          <button type="button" :class="{ on: adoption === '' }" @click="setAdoption('')">全部领养</button>
          <button v-for="a in ADOPTION_LIST" :key="a.key" type="button"
                  :class="[a.cls, { on: adoption === a.key }]" @click="setAdoption(a.key)">
            {{ a.ico }} {{ a.label }}
          </button>
        </div>
      </div>

      <div class="toolbar">
        <input v-model="q.keyword" placeholder="搜索名称 / 地点 / 描述" style="max-width:240px" @keyup.enter="search" />
        <select v-model="q.type" style="max-width:120px" @change="search">
          <option value="">全部类型</option><option value="cat">猫</option><option value="dog">狗</option><option value="other">其他</option>
        </select>
        <select v-model="q.status" style="max-width:130px" @change="search">
          <option value="">全部状态</option>
          <option v-for="s in STATUS_TILES" :key="s.key" :value="s.key">{{ s.label }}</option>
        </select>
        <button class="btn" @click="search">查询</button>
      </div>

      <div v-if="loading" class="empty">加载中...</div>
      <EmptyState v-else-if="!list.length" :text="emptyText" />
      <div v-else class="grid">
        <AnimalCard v-for="a in list" :key="a.id" :animal="a" />
      </div>
      <Pagination v-if="total > q.pageSize" v-model:page="q.page" :page-size="q.pageSize" :total="total" />
    </template>

    <!-- 救助日记（原毛孩日记：救助中心动态 + 领养人分享） -->
    <DiarySection v-else :topic="topic" :initial-tab="diaryTab" />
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
import DiarySection from '@/components/DiarySection.vue'
import { TOPICS, TOPIC_LIST, ADOPTION_TYPES, ADOPTION_LIST, topicImages } from '@/utils/topics'
import { toast } from '@/utils/toast'

const STATUS_TILES = [
  { key: 'observed', label: '未救助', ico: '🆘', cls: 'observed', tip: '等待救助 / 刚被发现' },
  { key: 'rescuing', label: '救助中', ico: '🏥', cls: 'rescuing', tip: '已接回，治疗观察中' },
  { key: 'available', label: '待领养', ico: '🏡', cls: 'available', tip: '已救助，等待新家' },
  { key: 'adopted', label: '已领养', ico: '💛', cls: 'adopted', tip: '已找到温暖的家' }
]

const route = useRoute()
const router = useRouter()
const pickTopic = (t) => (t === undefined || t === null ? '' : (TOPICS[t] ? t : ''))
const pickAdoption = (a) => (ADOPTION_TYPES[a] ? a : '')
const pickTab = (t) => (t === 'diary' ? 'diary' : 'animals')

const topic = ref(pickTopic(route.query.topic))
const adoption = ref(pickAdoption(route.query.adoption_type))
const tab = ref(pickTab(route.query.tab))
const diaryTab = computed(() => (route.query.dtab === 'adopter' ? 'adopter' : 'center'))

const counts = ref({ stray: 0, home: 0, exotic: 0, other: 0 })
const statusCounts = ref({ observed: 0, rescuing: 0, available: 0, adopted: 0 })
const q = reactive({ keyword: '', type: '', status: STATUS_TILES.some((s) => s.key === route.query.status) ? String(route.query.status) : '', page: 1, pageSize: 12 })
const list = ref([]), total = ref(0), loading = ref(true)

const rescuedCount = computed(() => (statusCounts.value.rescuing || 0) + (statusCounts.value.available || 0) + (statusCounts.value.adopted || 0))
const allCount = computed(() => TOPIC_LIST.reduce((sum, t) => sum + (counts.value[t.key] || 0), 0))
// 「全部」卡片轮播封面：最热门的 5 张救助登记封面图
const allCovers = ref([])
// 选中某个专题后只保留该专题卡片（避免其它专题干扰）
const visibleTopics = computed(() => (topic.value ? TOPIC_LIST.filter((t) => t.key === topic.value) : TOPIC_LIST))

const emptyText = computed(() => {
  const scope = topic.value ? `「${TOPICS[topic.value].label}」` : ''
  const st = STATUS_TILES.find((s) => s.key === q.status)
  return `${scope}${st ? `「${st.label}」状态下` : '下'}暂时没有符合条件的毛孩`
})

async function loadSummary() {
  try {
    const d = (await Animals.summary()).data
    counts.value = d.topics
    allCovers.value = Array.isArray(d.hotCovers) ? d.hotCovers : []
  } catch { /* 静默 */ }
}

// 各状态数量：按 status + topic 取 total，兼容新旧后端
async function loadStatusCounts() {
  try {
    const res = await Promise.all(STATUS_TILES.map((s) =>
      Animals.list({ status: s.key, topic: topic.value || undefined, page: 1, pageSize: 1 })
    ))
    const next = {}
    STATUS_TILES.forEach((s, i) => { next[s.key] = res[i]?.data?.total || 0 })
    statusCounts.value = next
  } catch { /* 静默 */ }
}

async function load() {
  loading.value = true
  try {
    const d = (await Animals.list({
      topic: topic.value || undefined,
      adoption_type: adoption.value || undefined,
      keyword: q.keyword || undefined,
      type: q.type || undefined,
      status: q.status || undefined,
      page: q.page, pageSize: q.pageSize
    })).data
    list.value = d.list; total.value = d.total
  } catch (e) { toast(e.message); list.value = []; total.value = 0 } finally { loading.value = false }
}
function search() { q.page = 1; load() }
function pickStatus(key) {
  q.status = q.status === key ? '' : key
  if (tab.value !== 'animals') tab.value = 'animals'
  q.page = 1
  syncQuery()
  load()
}
function syncQuery() {
  const query = { ...route.query }
  if (topic.value) query.topic = topic.value; else delete query.topic
  if (adoption.value) query.adoption_type = adoption.value; else delete query.adoption_type
  if (q.status) query.status = q.status; else delete query.status
  if (tab.value === 'diary') query.tab = 'diary'; else delete query.tab
  router.replace({ query })
}
function setTab(t) {
  if (tab.value === t) return
  tab.value = t
  syncQuery()
  if (t === 'animals') { load(); loadStatusCounts() }
}
function setTopic(t) {
  const next = topic.value === t ? '' : t
  if (next === topic.value) return
  topic.value = next
  q.page = 1
  syncQuery()
  load(); loadStatusCounts()
}
function setAdoption(a) { if (adoption.value === a) return; adoption.value = a; q.page = 1; syncQuery(); load() }

watch(() => q.page, load)
watch(() => route.query, (nq) => {
  const t = pickTopic(nq.topic), a = pickAdoption(nq.adoption_type), tb = pickTab(nq.tab)
  const st = STATUS_TILES.some((s) => s.key === nq.status) ? String(nq.status) : ''
  const changed = t !== topic.value || a !== adoption.value || tb !== tab.value || st !== q.status
  if (!changed) return
  topic.value = t; adoption.value = a; tab.value = tb; q.status = st; q.page = 1
  load(); loadStatusCounts()
})

onMounted(() => { load(); loadSummary(); loadStatusCounts() })
</script>
