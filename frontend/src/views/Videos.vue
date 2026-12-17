<template>
  <div class="clinic-page">
    <!-- 页头 + 搜索 -->
    <div class="clinic-hero">
      <div class="clinic-hero-ico">🩺</div>
      <div class="clinic-hero-main">
        <h2>守护课堂</h2>
        <p>毛孩受伤、感冒、误食，不确定怎么判断或先做些什么？搜一搜，看看兽医和资深铲屎官分享的急救与护理视频。内容来自哔哩哔哩公开视频，仅供参考，紧急情况请尽快就医。</p>
        <form class="clinic-search" @submit.prevent="submit">
          <input v-model="kw" placeholder="输入症状或关键词，如：猫呕吐、狗狗感冒、误食中毒" maxlength="40" />
          <button class="btn" type="submit">🔍 搜索视频</button>
        </form>
        <div class="clinic-topics">
          <button v-for="t in topics" :key="t.kw" type="button" class="clinic-chip"
                  :class="{ on: keyword === t.kw }" @click="pick(t.kw)">{{ t.label }}</button>
        </div>
      </div>
    </div>

    <div class="clinic-alert">
      ⚠️ 视频内容来自哔哩哔哩公开分享，仅作日常护理参考，不能替代兽医诊断。遇到大量出血、呼吸困难、抽搐、误食药物或持续呕吐等情况，请立即前往宠物医院。
    </div>

    <div class="section-head">
      <h3>🎬 「{{ keyword }}」相关视频</h3>
      <a :href="searchUrl || biliSearchUrl" target="_blank" rel="noopener noreferrer" class="btn ghost sm">在哔哩哔哩查看全部 →</a>
    </div>

    <div v-if="loading" class="empty">正在搜索视频…</div>
    <template v-else-if="list.length">
      <div class="vid-grid">
        <a v-for="v in list" :key="v.bvid" class="vid-card" :href="v.url" target="_blank" rel="noopener noreferrer" :title="v.title">
          <div class="vid-cover">
            <img v-if="v.cover" :src="v.cover" :alt="v.title" loading="lazy" referrerpolicy="no-referrer" />
            <span v-else class="vid-cover-ph">🎬</span>
            <span v-if="v.duration" class="vid-dur">{{ v.duration }}</span>
          </div>
          <div class="vid-body">
            <div class="vid-title">{{ v.title }}</div>
            <div class="vid-meta">
              <span class="vid-up">UP {{ v.author }}</span>
              <span>▶ {{ fmtPlay(v.play) }}</span>
            </div>
          </div>
        </a>
      </div>
      <div v-if="totalPages > 1" class="clinic-pager">
        <button class="btn ghost sm" :disabled="page <= 1" @click="goPage(page - 1)">← 上一页</button>
        <span class="muted small">第 {{ page }} / {{ totalPages }} 页</span>
        <button class="btn ghost sm" :disabled="page >= totalPages" @click="goPage(page + 1)">下一页 →</button>
      </div>
    </template>
    <div v-else class="card empty clinic-empty">
      <div class="ico">🔎</div>
      <p>暂时没有搜到「{{ keyword }}」相关的视频，可能是视频平台临时限流。</p>
      <a :href="searchUrl || biliSearchUrl" target="_blank" rel="noopener noreferrer" class="btn">去哔哩哔哩搜索 →</a>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Videos } from '@/api'
import { toast } from '@/utils/toast'

const DEFAULT_KW = '宠物急救常识'
const FALLBACK_TOPICS = [
  { label: '猫呕吐 / 腹泻', kw: '猫咪 呕吐 拉稀 怎么办' },
  { label: '狗狗感冒发烧', kw: '狗狗 感冒 发烧 症状 处理' },
  { label: '外伤出血止血', kw: '宠物 外伤 出血 止血 包扎' },
  { label: '误食 / 中毒', kw: '狗狗 误食 中毒 急救' },
  { label: '中暑急救', kw: '宠物 中暑 急救' },
  { label: '兔子胀气 / 拉稀', kw: '兔子 胀气 拉稀 怎么办' },
  { label: '守宫缺钙', kw: '守宫 缺钙 补钙' }
]

const route = useRoute()
const router = useRouter()
const keyword = ref(String(route.query.keyword || DEFAULT_KW).trim() || DEFAULT_KW)
const kw = ref(keyword.value)
const page = ref(1)
const list = ref([])
const totalPages = ref(0)
const searchUrl = ref('')
const loading = ref(false)
const topics = ref(FALLBACK_TOPICS)

const biliSearchUrl = computed(() => 'https://search.bilibili.com/all?keyword=' + encodeURIComponent(keyword.value))

function fmtPlay(n) {
  n = Number(n) || 0
  if (n >= 100000000) return (n / 100000000).toFixed(1) + '亿'
  if (n >= 10000) return (n / 10000).toFixed(1) + '万'
  return String(n)
}

async function load() {
  loading.value = true
  try {
    const d = (await Videos.search({ keyword: keyword.value, page: page.value })).data
    list.value = d.list || []
    totalPages.value = d.totalPages || 0
    searchUrl.value = d.searchUrl || ''
  } catch (e) {
    list.value = []
    toast(e.message || '视频搜索失败，请稍后重试')
  } finally {
    loading.value = false
  }
}

function submit() {
  const k = kw.value.trim()
  if (!k) { toast('请输入想了解的症状或关键词'); return }
  if (k === keyword.value) {
    if (page.value !== 1) { page.value = 1 }
    load()
    return
  }
  router.push({ path: '/videos', query: { keyword: k } })
}
function pick(t) {
  kw.value = t
  submit()
}
function goPage(p) {
  if (p < 1 || (totalPages.value && p > totalPages.value)) return
  page.value = p
  window.scrollTo({ top: 0, behavior: 'smooth' })
  load()
}

watch(() => route.query.keyword, (v) => {
  const k = String(v || DEFAULT_KW).trim() || DEFAULT_KW
  if (k === keyword.value && page.value === 1) return
  keyword.value = k
  kw.value = k
  page.value = 1
  load()
})

onMounted(async () => {
  try {
    const d = (await Videos.topics()).data
    if (d && d.list && d.list.length) topics.value = d.list
  } catch { /* 使用本地兜底主题 */ }
  load()
})
</script>
