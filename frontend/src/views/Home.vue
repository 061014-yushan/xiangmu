<template>
  <div>
    <!-- 已登录未实名：轻提示（游客不再显示提示条，浏览内容无需登录） -->
    <div v-if="auth.isLoggedIn && !auth.verified" class="login-bar warn">
      <span>🛡️ 你还没有完成实名认证，完成后可发帖、评论、登记救助</span>
      <router-link to="/verify" class="btn sm">去实名</router-link>
    </div>

    <div class="hero">
      <div class="hero-copy">
        <span class="hero-kicker">宠物救助与领养</span>
        <h2>让每一只毛孩，都被看见</h2>
        <p>发现需要帮助的毛孩，可以拍照登记或发到社区；志愿者与救助机构会跟进，也欢迎给待领养的它们一个家。</p>
        <div class="hero-cta">
          <router-link to="/rescues/new" class="btn">登记救助</router-link>
          <router-link to="/community" class="btn ghost">进入社区</router-link>
        </div>
      </div>
      <div class="hero-visual">
        <div v-for="(src, i) in heroPhotos" :key="i" class="hero-slide" :class="{ on: i === heroIdx }">
          <img :src="src" alt="等待被守护的毛孩" />
        </div>
      </div>
    </div>

    <!-- 守护驿站：三大专题毛孩档案 + 救助日记 -->
    <section class="topic-strip">
      <div class="topic-strip-head">
        <div>
          <h3>守护驿站</h3>
          <p>按专题查看毛孩档案与救助日记</p>
        </div>
        <div class="topic-strip-acts">
          <router-link to="/rescues/new" class="btn sm">＋ 救助登记</router-link>
          <router-link to="/topics" class="btn ghost sm">查看全部 →</router-link>
        </div>
      </div>
      <div class="topic-strip-grid">
        <router-link v-for="t in TOPIC_LIST" :key="t.key" :to="'/topics?topic=' + t.key"
                      class="topic-mini" :class="[t.cls, { 'has-img': topicImages(t).length }]">
          <template v-if="topicImages(t).length">
            <TopicBackdrop :images="topicImages(t)" img-class="topic-mini-bg" :alt="t.label" :pos="t.pos" />
            <span class="topic-mini-shade"></span>
          </template>
          <span v-else class="topic-mini-ico">{{ t.ico }}</span>
          <span class="topic-mini-main">
            <b>{{ t.label }}</b>
            <em>{{ t.examples }}</em>
          </span>
          <span class="topic-mini-n">{{ summary.topics[t.key] || 0 }} 只</span>
        </router-link>
      </div>
    </section>

    <!-- 守护课堂：宠物急救 / 护理视频搜索 -->
    <section class="clinic-strip">
      <div class="clinic-strip-main">
        <div>
          <h3>守护课堂</h3>
          <p>搜索宠物急救与护理视频，先做应急处理，再联系救助。</p>
        </div>
      </div>
      <div class="clinic-strip-side">
        <form class="clinic-strip-form" @submit.prevent="goClinic">
          <input v-model="clinicKw" placeholder="搜症状，如：猫咪呕吐怎么办" maxlength="40" />
          <button class="btn sm" type="submit">🔍 搜索</button>
        </form>
        <div class="clinic-strip-tags">
          <button v-for="t in CLINIC_TAGS" :key="t.kw" type="button" @click="goClinicKw(t.kw)">{{ t.label }}</button>
        </div>
      </div>
    </section>

    <!-- 爱心活动 -->
    <section class="act-section">
      <div class="act-section-head">
        <div>
          <h3>爱心活动</h3>
          <p>志愿招募、暖窝计划、领养日</p>
        </div>
        <router-link to="/activities" class="btn ghost sm">查看全部 →</router-link>
      </div>
      <div v-if="activities.length" class="act-grid act-grid-home">
        <ActivityCard v-for="a in activities" :key="a.id" :item="a" />
      </div>
      <div v-else class="small muted">活动筹备中，稍后再来看看 🐾</div>
    </section>

    <!-- 领养窗口：按流浪领养 / 转让领养分类 -->
    <div class="section-head">
      <h3>领养窗口</h3>
      <span class="muted small">流浪领养在线申请 · 转让领养直接联系原主人</span>
    </div>
    <div class="adopt-bar card">
      <div class="adopt-seg">
        <button type="button" :class="{ on: !q.adoption_type }" @click="setAdoption('')">全部</button>
        <button v-for="a in ADOPTION_LIST" :key="a.key" type="button"
                :class="[a.cls, { on: q.adoption_type === a.key }]" @click="setAdoption(a.key)">
          {{ a.ico }} {{ a.label }}
          <i>{{ summary.adoption[a.key] || 0 }}</i>
        </button>
      </div>
    </div>

    <div class="toolbar">
      <input v-model="q.keyword" placeholder="搜索名称 / 地点 / 描述" style="max-width:240px" @keyup.enter="search" />
      <select v-model="q.topic" style="max-width:140px" @change="search">
        <option value="">全部类别</option>
        <option v-for="t in TOPIC_LIST" :key="t.key" :value="t.key">{{ t.label }}</option>
      </select>
      <select v-model="q.type" style="max-width:110px" @change="search">
        <option value="">全部类型</option><option value="cat">猫</option><option value="dog">狗</option><option value="other">其他</option>
      </select>
      <select v-model="q.status" style="max-width:130px" @change="search">
        <option value="">全部状态</option>
        <option value="observed">待救助</option><option value="rescuing">救助中</option>
        <option value="available">待领养</option><option value="adopted">已领养</option>
      </select>
      <button class="btn" @click="search">查询</button>
    </div>

    <div v-if="loading" class="empty">加载中...</div>
    <EmptyState v-else-if="!list.length" text="没有符合条件的动物" />
    <div v-else class="grid">
      <AnimalCard v-for="a in list" :key="a.id" :animal="a" />
    </div>
    <Pagination v-if="total > q.pageSize" v-model:page="q.page" :page-size="q.pageSize" :total="total" />
  </div>
</template>
<script setup>
import { reactive, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { Animals, Activities } from '@/api'
import AnimalCard from '@/components/AnimalCard.vue'
import ActivityCard from '@/components/ActivityCard.vue'
import Pagination from '@/components/Pagination.vue'
import EmptyState from '@/components/EmptyState.vue'
import TopicBackdrop from '@/components/TopicBackdrop.vue'
import { TOPIC_LIST, ADOPTION_LIST, topicImages } from '@/utils/topics'
import { toast } from '@/utils/toast'
import { useAuthStore } from '@/stores/auth'
const auth = useAuthStore()
const router = useRouter()
const heroPhotos = TOPIC_LIST.map(t => topicImages(t)[0]).filter(Boolean)
const heroIdx = ref(0)
let heroTimer = null
const clinicKw = ref('')
const CLINIC_TAGS = [
  { label: '猫呕吐', kw: '猫咪 呕吐 怎么办' },
  { label: '狗狗感冒', kw: '狗狗 感冒 症状 处理' },
  { label: '误食中毒', kw: '狗狗 误食 中毒 急救' },
  { label: '外伤止血', kw: '宠物 外伤 出血 止血 包扎' },
  { label: '中暑急救', kw: '宠物 中暑 急救' },
  { label: '守宫缺钙', kw: '守宫 缺钙 补钙' }
]
function goClinicKw(k) { router.push({ path: '/videos', query: { keyword: k } }) }
function goClinic() {
  const k = clinicKw.value.trim()
  router.push(k ? { path: '/videos', query: { keyword: k } } : '/videos')
}
const q = reactive({ keyword: '', topic: '', adoption_type: '', type: '', status: '', page: 1, pageSize: 12 })
const list = ref([]), total = ref(0), loading = ref(true)
const activities = ref([])
const summary = ref({ topics: { stray: 0, home: 0, exotic: 0 }, adoption: { stray: 0, transfer: 0 } })
async function loadActivities() {
  try { activities.value = (await Activities.list({ status: 'ongoing', pageSize: 3 })).data.list }
  catch { /* 静默 */ }
}
async function loadSummary() {
  try { summary.value = (await Animals.summary()).data } catch { /* 静默 */ }
}
async function load() {
  loading.value = true
  try {
    const d = (await Animals.list({
      ...q,
      keyword: q.keyword || undefined, topic: q.topic || undefined,
      adoption_type: q.adoption_type || undefined,
      type: q.type || undefined, status: q.status || undefined
    })).data
    list.value = d.list; total.value = d.total
  } catch (e) { toast(e.message) } finally { loading.value = false }
}
function search() { q.page = 1; load() }
function setAdoption(a) { if (q.adoption_type === a) return; q.adoption_type = a; search() }
watch(() => q.page, load)
onMounted(() => {
  load(); loadActivities(); loadSummary()
  if (heroPhotos.length > 1) {
    heroTimer = setInterval(() => { heroIdx.value = (heroIdx.value + 1) % heroPhotos.length }, 2000)
  }
})
onBeforeUnmount(() => { if (heroTimer) clearInterval(heroTimer) })
</script>
