<template>
  <div>
    <!-- 未登录访客：提示登录（登录后自动进入实名认证） -->
    <div v-if="!auth.isLoggedIn" class="login-bar">
      <span>👋 游客你好！浏览内容无需登录，但发帖、评论、登记救助需要账号并实名认证</span>
      <div class="login-bar-btns">
        <router-link to="/login" class="btn sm">登录</router-link>
        <router-link to="/register" class="btn sm ghost">注册账号</router-link>
      </div>
    </div>
    <!-- 已登录未实名：轻提示 -->
    <div v-else-if="!auth.verified" class="login-bar warn">
      <span>🛡️ 你还没有完成实名认证，完成后可发帖、评论、登记救助</span>
      <router-link to="/verify" class="btn sm">去实名</router-link>
    </div>

    <div class="hero">
      <span class="hero-ico">🐾</span>
      <div>
        <h2>毛孩之家 · 宠物救助与领养平台</h2>
        <p>路边的流浪猫狗、需要转让的家养宠物、缺钙的守宫和卡皮巴拉……拍下来、发出来——志愿者和救助机构会去帮它们，好心人会把它们带回家。</p>
      </div>
      <div class="hero-cta">
        <router-link to="/community" class="btn ghost">🐱 进入社区</router-link>
        <router-link to="/rescues/new" class="btn">📣 登记救助</router-link>
      </div>
    </div>

    <!-- 守护驿站：街角守望 / 宠爱接力 / 异宠守护 -->
    <section class="topic-strip">
      <div class="topic-strip-head">
        <div>
          <h3>🧭 守护驿站</h3>
          <p>三大专题：街角守望 · 宠爱接力 · 异宠守护</p>
        </div>
        <router-link to="/topics" class="btn ghost sm">查看全部类别 →</router-link>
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

    <!-- 守护课堂：宠物急救 / 护理视频搜索（哔哩哔哩公开内容） -->
    <section class="clinic-strip">
      <div class="clinic-strip-main">
        <span class="clinic-strip-ico">🩺</span>
        <div>
          <h3>守护课堂</h3>
          <p>毛孩受伤、感冒、误食不知道怎么办？搜一搜宠物急救与护理视频，先稳住情况，再等救助。</p>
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

    <!-- 爱心活动：推文式链接卡片，点进去看活动详情 -->
    <section class="act-section">
      <div class="act-section-head">
        <div>
          <h3>💛 爱心活动</h3>
          <p>志愿招募、暖窝计划、领养日……找一件能搭把手的小事</p>
        </div>
        <router-link to="/activities" class="btn ghost sm">查看全部活动 →</router-link>
      </div>
      <div v-if="activities.length" class="act-grid act-grid-home">
        <ActivityCard v-for="a in activities" :key="a.id" :item="a" />
      </div>
      <div v-else class="small muted">活动筹备中，稍后再来看看 🐾</div>
    </section>

    <!-- 领养窗口：按流浪领养 / 转让领养分类 -->
    <div class="section-head">
      <h3>🏡 领养窗口</h3>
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
      <p class="adopt-tip">{{ adoptTip }}</p>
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
import { reactive, ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Animals, Activities } from '@/api'
import AnimalCard from '@/components/AnimalCard.vue'
import ActivityCard from '@/components/ActivityCard.vue'
import Pagination from '@/components/Pagination.vue'
import EmptyState from '@/components/EmptyState.vue'
import TopicBackdrop from '@/components/TopicBackdrop.vue'
import { TOPIC_LIST, ADOPTION_LIST, ADOPTION_TYPES, topicImages } from '@/utils/topics'
import { toast } from '@/utils/toast'
import { useAuthStore } from '@/stores/auth'
const auth = useAuthStore()
const router = useRouter()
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
const q = reactive({ keyword: '', topic: '', adoption_type: '', type: '', status: '', page: 1, pageSize: 9 })
const list = ref([]), total = ref(0), loading = ref(true)
const activities = ref([])
const summary = ref({ topics: { stray: 0, home: 0, exotic: 0 }, adoption: { stray: 0, transfer: 0 } })
const adoptTip = computed(() => {
  if (q.adoption_type) return ADOPTION_TYPES[q.adoption_type].desc
  return '「流浪领养」可在线提交领养申请；「转让领养」由原主人直接对接，卡片与详情页会展示联系方式。'
})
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
onMounted(() => { load(); loadActivities(); loadSummary() })
</script>
