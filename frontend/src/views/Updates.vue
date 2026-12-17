<template>
  <div>
    <!-- 页头 -->
    <div class="upd-hero">
      <div class="upd-hero-ico">📔</div>
      <div>
        <h2>毛孩日记</h2>
        <p>救助之后的故事同样重要——救助中心记录它们的康复，领养人分享它们的新生活</p>
      </div>
    </div>

    <!-- 两个分窗入口 -->
    <div class="upd-tabs">
      <button class="upd-tab" :class="{ active: tab === 'center' }" @click="switchTab('center')">
        <span class="upd-tab-ico">🏥</span>
        <span class="upd-tab-tt">救助中心动态</span>
        <span class="upd-tab-sub">救助中心对已救助毛孩的情况说明</span>
        <span class="upd-tab-n">{{ count.center }} 篇</span>
      </button>
      <button class="upd-tab" :class="{ active: tab === 'adopter' }" @click="switchTab('adopter')">
        <span class="upd-tab-ico">🏠</span>
        <span class="upd-tab-tt">领养人分享</span>
        <span class="upd-tab-sub">领养之后，毛孩的近况更新</span>
        <span class="upd-tab-n">{{ count.adopter }} 篇</span>
      </button>
    </div>

    <!-- 发布入口 / 提示 -->
    <div class="upd-bar">
      <template v-if="auth.isLoggedIn && auth.verified">
        <span class="muted small">{{ canCenter ? '你发布时可以选择分窗（救助中心 / 领养人）' : '发布将进入「领养人分享」分窗' }}</span>
        <button class="btn sm" @click="openPublish">✍️ 发布动态</button>
      </template>
      <template v-else-if="auth.isLoggedIn">
        <span class="muted small">🛡️ 发布毛孩日记需先完成实名认证</span>
        <router-link to="/verify" class="btn sm">去实名</router-link>
      </template>
      <template v-else>
        <span class="muted small">👋 登录并完成实名认证后，可以发布救助动态 / 领养分享</span>
        <router-link to="/login" class="btn sm">去登录</router-link>
      </template>
    </div>

    <!-- 列表 -->
    <div v-if="loading" class="empty">加载中...</div>
    <EmptyState v-else-if="!list.length" :text="tab === 'center' ? '救助中心还没有发布动态' : '还没有领养人分享，期待第一个好消息'" />
    <div v-else style="display:flex;flex-direction:column">
      <div v-for="u in list" :key="u.id" class="card upd-card">
        <img v-if="u.image_path" :src="u.image_path" class="upd-img" :alt="u.title" @click="viewer = u.image_path" />
        <div class="upd-body">
          <div class="upd-top">
            <span class="chip src" :class="u.source">
              {{ u.source === 'center' ? '🏥 救助中心' : '🏠 领养人' }}
            </span>
            <span v-if="u.animal_name" class="chip animal">
              {{ EMOJI[u.animal_type] || '🐾' }} {{ u.animal_name }}
            </span>
            <span class="muted small upd-time">{{ fmtTime(u.created_at) }}</span>
          </div>
          <h3 class="upd-title">{{ u.title }}</h3>
          <p v-if="u.content" class="upd-text">{{ u.content }}</p>
          <div class="upd-meta">
            <span class="avatar">{{ (u.author_name || 'U').slice(0, 1) }}</span>
            <span>{{ u.author_name }}</span>
            <span class="upd-acts">
              <button class="act-btn" :class="{ liked: !!likedSet[u.id] }" @click="doLike(u)">
                {{ likedSet[u.id] ? '❤️' : '🤍' }} {{ u.likes }}
              </button>
              <button v-if="auth.user && auth.user.id === u.author_id" class="act-btn danger" @click="delUpdate(u)">删除</button>
            </span>
          </div>
        </div>
      </div>
      <Pagination v-if="total > pageSize" :page="page" :page-size="pageSize" :total="total" @update:page="onPage" />
    </div>

    <!-- 发布弹窗 -->
    <div v-if="showPublish" class="modal-mask" @click.self="showPublish = false">
      <div class="modal" style="max-width:560px">
        <div class="pm-head">
          <div class="pm-logo">{{ canCenter ? '✍️' : '🏠' }}</div>
          <div class="pm-titles">
            <h3>发布毛孩日记</h3>
            <p>把救助之后的好消息记录下来</p>
          </div>
          <button type="button" class="pm-x" @click="showPublish = false">✕</button>
        </div>
        <form @submit.prevent="submit" style="padding-top:14px">
          <div v-if="canCenter" style="margin-bottom:12px">
            <label>发布到</label>
            <div class="seg">
              <button type="button" :class="{ on: form.source === 'center' }" @click="form.source = 'center'">🏥 救助中心动态</button>
              <button type="button" :class="{ on: form.source === 'adopter' }" @click="form.source = 'adopter'">🏠 领养人分享</button>
            </div>
          </div>
          <label>关联毛孩（选填）</label>
          <select v-model="form.animal_id">
            <option value="">— 不关联 —</option>
            <option v-for="a in animals" :key="a.id" :value="a.id">{{ a.name }}（{{ typeText(a.type) }}）</option>
          </select>
          <label>标题 *</label>
          <input v-model="form.title" maxlength="60" placeholder="如：小橘疫苗全部完成，可以预约领养啦" />
          <label>内容</label>
          <textarea v-model="form.content" maxlength="500" placeholder="毛孩的近况、健康状况、生活变化…"></textarea>
          <label>配图（拍照 / 相册）</label>
          <input ref="fileRef" type="file" accept="image/*" capture="environment" hidden @change="onPickFile" />
          <div v-if="!form.image" class="upload-drop" style="min-height:90px;display:flex;flex-direction:column;justify-content:center"
               @click="fileRef && fileRef.click()">
            <span class="u-ico">📷</span>
            <span>点击拍照 / 选择图片（选填）</span>
          </div>
          <div v-else class="upload-preview">
            <img :src="form.image" />
            <div class="u-bar">
              <button type="button" @click="fileRef && fileRef.click()">🔄 更换</button>
              <button type="button" @click="form.image = ''">✕ 移除</button>
            </div>
          </div>
          <div v-if="uploading" class="muted small" style="margin-top:8px">⏳ 图片上传中…</div>
          <div class="m-foot">
            <button type="button" class="btn ghost" @click="showPublish = false">取消</button>
            <button class="btn" type="submit" :disabled="uploading || !form.title.trim()">发布</button>
          </div>
        </form>
      </div>
    </div>

    <!-- 大图 -->
    <div v-if="viewer" class="img-viewer" @click="viewer = ''"><img :src="viewer" /></div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { Updates, Animals, Upload } from '@/api'
import Pagination from '@/components/Pagination.vue'
import EmptyState from '@/components/EmptyState.vue'
import { toast } from '@/utils/toast'

const EMOJI = { cat: '🐱', dog: '🐶', other: '🐾' }
const typeText = (t) => (t === 'cat' ? '猫咪' : t === 'dog' ? '狗狗' : '其他')

const auth = useAuthStore()
const router = useRouter()
const canCenter = computed(() => ['volunteer', 'admin'].includes(auth.role))

const tab = ref('center')
const list = ref([])
const count = ref({ center: 0, adopter: 0 })
const total = ref(0)
const page = ref(1)
const pageSize = 10
const loading = ref(true)
const viewer = ref('')
const likedSet = ref({})

const showPublish = ref(false)
const uploading = ref(false)
const fileRef = ref(null)
const form = ref({ source: 'center', animal_id: '', title: '', content: '', image: '' })
const animals = ref([])

function fmtTime(s) {
  if (!s) return ''
  const d = new Date(String(s).replace(' ', 'T'))
  if (isNaN(d.getTime())) return s
  const diff = (Date.now() - d.getTime()) / 1000
  if (diff < 60) return '刚刚'
  if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前'
  if (diff < 86400) return Math.floor(diff / 3600) + ' 小时前'
  return s.slice(5, 16).replace('T', ' ')
}

async function load() {
  loading.value = true
  try {
    const d = (await Updates.list({ source: tab.value, page: page.value, pageSize })).data
    list.value = d.list
    total.value = d.total
  } catch { list.value = [] }
  loading.value = false
}
async function loadCounts() {
  try {
    const [c, a] = await Promise.all([
      Updates.list({ source: 'center', page: 1, pageSize: 1 }),
      Updates.list({ source: 'adopter', page: 1, pageSize: 1 })
    ])
    count.value = { center: c.data.total, adopter: a.data.total }
  } catch { /* 静默 */ }
}
function switchTab(t) { tab.value = t; page.value = 1; load() }
function onPage(p) { page.value = p; window.scrollTo({ top: 0, behavior: 'smooth' }); load() }

async function doLike(u) {
  if (!auth.isLoggedIn) { router.push('/login'); return }
  try {
    const d = (await Updates.like(u.id)).data
    u.likes = d.likes
    likedSet.value[u.id] = true
  } catch { /* 统一提示 */ }
}
async function delUpdate(u) {
  if (!window.confirm('确定删除这条日记吗？')) return
  try {
    await Updates.del(u.id)
    toast('已删除', 'ok')
    await Promise.all([load(), loadCounts()])
  } catch { /* 统一提示 */ }
}

function openPublish() {
  form.value = { source: canCenter.value ? 'center' : 'adopter', animal_id: '', title: '', content: '', image: '' }
  showPublish.value = true
}
async function onPickFile(e) {
  const f = e.target.files && e.target.files[0]
  if (f) uploadFile(f)
  e.target.value = ''
}
async function uploadFile(f) {
  if (!/^image\//.test(f.type)) { toast('请选择图片文件'); return }
  uploading.value = true
  try { form.value.image = (await Upload.upload(f)).data.url }
  catch { /* 统一提示 */ }
  uploading.value = false
}
async function submit() {
  if (!form.value.title.trim()) return
  uploading.value = true
  try {
    await Updates.create({
      source: form.value.source,
      animal_id: form.value.animal_id || null,
      title: form.value.title.trim(),
      content: form.value.content,
      image_path: form.value.image || null
    })
    toast('发布成功', 'ok')
    showPublish.value = false
    page.value = 1
    await Promise.all([load(), loadCounts()])
  } catch { /* 统一提示 */ }
  uploading.value = false
}

onMounted(async () => {
  load()
  loadCounts()
  if (auth.isLoggedIn && auth.verified) {
    try {
      const d = (await Animals.list({ pageSize: 100 })).data
      animals.value = d.list
    } catch { /* 静默 */ }
  }
})
</script>
