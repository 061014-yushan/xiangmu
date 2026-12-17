<template>
  <div>
    <!-- 大类入口 -->
    <div class="ctabs">
      <button v-for="c in tabList" :key="c" class="ctab" :class="{ active: activeCat === c }" @click="selectCat(c)">
        {{ c === '全部' ? '🏠 全部' : EMOJI[c] + ' ' + c }}
      </button>
    </div>

    <!-- 顶部横幅：默认显示当前分类代表图，悬停分类卡片时切换为该卡片完整图片 -->
    <div class="banner">
      <img v-if="bannerImg" :src="bannerImg" :key="bannerImg" alt="" />
      <span v-else class="banner-emoji">{{ EMOJI[activeCat] || '🐾' }}</span>
      <div class="banner-mask">
        <span class="banner-title">{{ activeCat === '全部' ? '毛孩之家 · 流浪宠物社区' : (EMOJI[activeCat] || '🐾') + ' ' + activeCat + ' 专区' }}</span>
        <span class="banner-sub">{{ bannerSub }}</span>
      </div>
    </div>

    <!-- 分类卡片：封面 = 该分类讨论最高的宠物照片 -->
    <div class="cat-row">
      <div
        v-for="c in catList" :key="c.category" class="cat-card"
        @mouseenter="hoverCat = c" @mouseleave="hoverCat = null"
        @click="selectCat(c.category)"
      >
        <img v-if="c.cover" :src="c.cover" :alt="c.category" loading="lazy" />
        <span v-else class="cat-emoji">{{ EMOJI[c.category] }}</span>
        <div class="cat-mask">
          <div class="cat-name">{{ EMOJI[c.category] }} {{ c.category }}</div>
          <div class="cat-heat">{{ c.posts }} 条动态 · 热度 {{ c.heat }}</div>
        </div>
      </div>
      <div v-if="!catList.length" class="card" style="flex:1;display:grid;place-items:center;color:var(--muted);padding:20px">
        还没有动态，成为第一个发布的人吧 🐾
      </div>
    </div>

    <!-- 实名 / 登录提示 -->
    <div v-if="auth.isLoggedIn && !auth.verified" class="alert warn">
      🛡️ 社区内容涉及流浪宠物的生命安全，发布前需要完成实名认证。
      <router-link to="/verify" class="btn sm">立即实名</router-link>
    </div>
    <div v-else-if="!auth.isLoggedIn" class="alert info">
      👋 登录后即可发布动态、评论和点赞，帮助更多毛孩被看见。
      <router-link to="/login" class="btn sm">去登录</router-link>
    </div>

    <!-- 帖子流 -->
    <div v-if="posts.length" style="display:flex;flex-direction:column">
      <div v-for="p in posts" :key="p.id" class="card post-card">
        <div class="post-img" @click="openViewer(p.image_path)">
          <img v-if="p.image_path" :src="p.image_path" loading="lazy" :alt="p.title" />
          <span v-else>{{ EMOJI[p.category] }}</span>
        </div>
        <div class="post-body">
          <h3 class="post-title" @click="toggle(p)">{{ p.title }}</h3>
          <div class="post-tags">
            <span class="chip">{{ EMOJI[p.category] }} {{ p.category }}</span>
            <span v-if="p.category_src === 'ai'" class="tag rescuing">🔍 AI 图片识别</span>
            <template v-if="p.tags">
              <span v-for="t in p.tags.split(',')" :key="t" v-show="t" class="chip">#{{ t }}</span>
            </template>
          </div>
          <p v-if="p.content" class="post-text">{{ p.content }}</p>
          <div class="post-meta">
            <span class="avatar">{{ p.author_name.slice(0, 1) }}</span>
            <span>{{ p.author_name }}</span>
            <span class="muted">{{ fmtTime(p.created_at) }}</span>
            <span class="post-acts">
              <button class="act-btn" @click="toggle(p)">💬 {{ p.comments }}</button>
              <button class="act-btn" :class="{ liked: !!likedSet[p.id] }" @click="doLike(p)">{{ likedSet[p.id] ? '❤️' : '🤍' }} {{ p.likes }}</button>
            </span>
          </div>
          <!-- 评论区 -->
          <div v-if="openId === p.id" class="comments">
            <div v-for="c in p._comments" :key="c.id" class="comment">
              <span class="avatar">{{ c.author_name.slice(0, 1) }}</span>
              <div class="c-main">
                <div class="c-name">
                  {{ c.author_name }}
                  <span v-if="auth.user && auth.user.id === c.author_id" class="c-mine">我</span>
                  <span class="muted">· {{ fmtTime(c.created_at) }}</span>
                </div>
                <p class="c-text">{{ c.content }}</p>
              </div>
              <button v-if="auth.user && auth.user.id === c.author_id" type="button" class="c-del"
                      title="删除我的评论" @click="delComment(p, c)">✕</button>
            </div>
            <div v-if="!(p._comments && p._comments.length)" class="muted small">还没有评论，来说点什么吧～</div>
            <div v-if="auth.isLoggedIn && auth.verified" class="comment-form">
              <input v-model="cTexts[p.id]" placeholder="友善评论，给毛孩一点温暖…" @keyup.enter="doComment(p)" />
              <button class="btn sm" @click="doComment(p)">评论</button>
            </div>
            <div v-else class="muted small">
              <template v-if="auth.isLoggedIn">完成实名认证后可评论　<router-link to="/verify">去实名 →</router-link></template>
              <template v-else>登录并完成实名认证后可评论　<router-link to="/login">去登录 →</router-link></template>
            </div>
          </div>
        </div>
      </div>
      <Pagination :page="page" :page-size="pageSize" :total="total" @update:page="onPage" />
    </div>
    <div v-else class="card empty">
      <div class="ico">🐾</div>
      这里还没有动态，发布第一条求助或分享吧
    </div>

    <!-- 悬浮发布按钮 -->
    <button class="float-btn" @click="openPublish">📷 发布动态</button>

    <!-- 发布弹窗：左表单 + 右实时预览 -->
    <div v-if="showPublish" class="modal-mask" @click.self="showPublish = false">
      <div class="modal pub-modal">
        <div class="pm-head">
          <div class="pm-logo">📷</div>
          <div class="pm-titles">
            <h3>发布动态</h3>
            <p>带上 #标签 自动分类；无标签时按图片 AI 识别分类</p>
          </div>
          <button type="button" class="pm-x" @click="showPublish = false">✕</button>
        </div>

        <form class="pm-body" @submit.prevent="submitPost">
          <div class="pm-fields">
            <div class="pm-field">
              <label>标题 <span class="req">*</span></label>
              <input v-model="form.title" maxlength="60" placeholder="如：楼下花坛发现一只受伤的小猫，求附近好心人" />
              <div class="pm-count"><span :class="{ over: form.title.length >= 60 }">{{ form.title.length }}/60</span></div>
            </div>

            <div class="pm-field">
              <label>标签</label>
              <input v-model="form.tags" placeholder="#小猫 #小区门口 #急需救助" @keyup.enter.prevent />
              <div v-if="parsedTags.length" class="pm-tags">
                <span v-for="t in parsedTags" :key="t" class="pm-tag">#{{ t }}</span>
                <span class="pm-hint">已识别 {{ parsedTags.length }} 个标签，将自动分类</span>
              </div>
              <div class="pm-quick">
                <button v-for="t in quickTags" :key="t" type="button" class="pm-quick-btn" @click="quickTag(t)">+ {{ t }}</button>
              </div>
            </div>

            <div class="pm-field">
              <label>详细描述</label>
              <textarea v-model="form.content" maxlength="500" placeholder="发现的位置、宠物状况、已经做了哪些处理…"></textarea>
            </div>
          </div>

          <div class="pm-media">
            <input ref="fileRef" type="file" accept="image/*" capture="environment" hidden @change="onPickFile" />
            <div v-if="!form.image" class="upload-drop" :class="{ drag, vertical: !!form.image }"
                 @click="fileRef && fileRef.click()"
                 @dragover.prevent="drag = true" @dragleave="drag = false" @drop.prevent="onDrop">
              <span class="u-ico">📷</span>
              <b>添加配图</b>
              <span>点击拍照 / 从相册选择<br/>或拖拽图片到此处</span>
            </div>
            <div v-else class="upload-preview">
              <img :src="form.image" />
              <div class="u-bar">
                <button type="button" @click="fileRef && fileRef.click()">🔄 更换</button>
                <button type="button" @click="form.image = ''; form.imgName = ''">✕ 移除</button>
              </div>
            </div>
            <div v-if="uploading" class="pm-uploading">⏳ 图片上传中…</div>
            <div v-if="!form.image && !uploading" class="pm-media-note">💡 有配图的动态更容易被关注</div>
          </div>
        </form>

        <div class="pm-foot">
          <button type="button" class="btn ghost" @click="showPublish = false">取消</button>
          <button class="btn" type="submit" :disabled="uploading || !form.title.trim()">
            {{ uploading ? '图片上传中…' : '🚀 发布动态' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 大图查看 -->
    <div v-if="viewer" class="img-viewer" @click="viewer = ''">
      <img :src="viewer" />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { Community, Upload } from '@/api'
import { toast } from '@/utils/toast'
import Pagination from '@/components/Pagination.vue'

const EMOJI = { 猫咪: '🐱', 狗狗: '🐶', 兔子: '🐰', 鸟类: '🐦', 爬宠: '🦎', 其他: '🐾' }

const auth = useAuthStore()
const router = useRouter()

const activeCat = ref('全部')
const catList = ref([])
const posts = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = 10
const hoverCat = ref(null)
const openId = ref(null)
const cTexts = ref({})
const likedSet = ref({})
const showPublish = ref(false)
const uploading = ref(false)
const drag = ref(false)
const viewer = ref('')
const fileRef = ref(null)
const form = ref({ title: '', content: '', tags: '', image: '', imgName: '' })

const tabList = computed(() => ['全部', ...catList.value.map((c) => c.category)])
const bannerSub = computed(() => {
  if (activeCat.value === '全部') return '共 ' + total.value + ' 条求助与讨论'
  const c = catInfo(activeCat.value)
  return (c ? c.posts : 0) + ' 条动态 · 热度 ' + (c ? c.heat : 0)
})
const catInfo = (cat) => catList.value.find((c) => c.category === cat)

// 发布弹窗：标签实时解析（与后端 parseTags 规则一致，最多 8 个）
const parsedTags = computed(() =>
  (form.value.tags || '').split(/[#\s,，]+/).map((t) => t.trim()).filter(Boolean).slice(0, 8)
)
const quickTags = ['小猫', '小狗', '急需救助', '已安置', '求领养', '已找到主人']
function quickTag(t) {
  const cur = (form.value.tags || '').replace(/\s*$/, '')
  if (parsedTags.value.includes(t)) return
  form.value.tags = (cur + ' #' + t).replace(/\s*$/, '')
}
const bannerImg = computed(() => {
  if (hoverCat.value?.cover) return hoverCat.value.cover
  if (activeCat.value === '全部') return catList.value[0]?.cover || null
  return catInfo(activeCat.value)?.cover || null
})

function openViewer(url) { if (url) viewer.value = url }
function fmtTime(s) {
  if (!s) return ''
  const d = new Date(String(s).replace(' ', 'T'))
  if (isNaN(d.getTime())) return s
  const now = new Date()
  const diff = (now - d) / 1000
  if (diff < 60) return '刚刚'
  if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前'
  if (diff < 86400) return Math.floor(diff / 3600) + ' 小时前'
  return s.slice(5, 16).replace('T', ' ')
}

async function loadCategories() {
  try {
    const d = (await Community.categories()).data
    catList.value = d.list
  } catch { /* 接口未就绪时静默 */ }
}
async function loadPosts() {
  try {
    const params = { page: page.value, pageSize }
    if (activeCat.value !== '全部') params.category = activeCat.value
    const d = (await Community.posts(params)).data
    posts.value = d.list
    total.value = d.total
  } catch { posts.value = [] }
}
function selectCat(c) {
  activeCat.value = c
  page.value = 1
  loadPosts()
}
function onPage(p) {
  page.value = p
  window.scrollTo({ top: 0, behavior: 'smooth' })
  loadPosts()
}
async function toggle(p) {
  if (openId.value === p.id) { openId.value = null; return }
  openId.value = p.id
  if (!p._comments) {
    p._comments = [] // 先给空数组，避免渲染时读 undefined.length 崩溃
    try {
      const d = (await Community.post(p.id)).data
      if (openId.value === p.id) p._comments = d.comments
    } catch { p._comments = p._comments || [] }
  }
}
async function doLike(p) {
  if (!auth.isLoggedIn) { router.push('/login'); return }
  try {
    const d = (await Community.like(p.id)).data
    p.likes = d.likes
    likedSet.value[p.id] = true
  } catch (e) { /* 错误提示由请求封装统一处理 */ }
}
async function delComment(p, c) {
  if (!window.confirm('确定删除这条评论吗？')) return
  try {
    const d = (await Community.delComment(p.id, c.id)).data
    p._comments = d.comments
    p.comments = d.comments.length
    toast('评论已删除', 'ok')
  } catch { /* 统一提示 */ }
}
async function doComment(p) {
  const text = (cTexts.value[p.id] || '').trim()
  if (!text) return
  try {
    await Community.comment(p.id, { content: text })
    cTexts.value[p.id] = ''
    const d = (await Community.post(p.id)).data
    p._comments = d.comments
    p.comments = d.comments.length
  } catch { /* 统一提示 */ }
}

function openPublish() {
  if (!auth.isLoggedIn) { router.push('/login'); return }
  if (!auth.verified) { router.push('/verify'); return }
  form.value = { title: '', content: '', tags: '', image: '', imgName: '' }
  showPublish.value = true
}
function onPickFile(e) {
  const f = e.target.files && e.target.files[0]
  if (f) uploadFile(f)
  e.target.value = ''
}
function onDrop(e) {
  drag.value = false
  const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]
  if (f) uploadFile(f)
}
async function uploadFile(f) {
  if (!/^image\//.test(f.type)) { alert('请选择图片文件'); return }
  uploading.value = true
  try {
    const d = (await Upload.upload(f)).data
    form.value.image = d.url
    form.value.imgName = d.url
  } catch { /* 统一提示 */ }
  uploading.value = false
}
async function submitPost() {
  if (!form.value.title.trim()) return
  uploading.value = true
  try {
    await Community.create({
      title: form.value.title.trim(),
      content: form.value.content,
      tags: form.value.tags,
      image_path: form.value.image || null
    })
    showPublish.value = false
    page.value = 1
    await Promise.all([loadPosts(), loadCategories()])
  } catch { /* 统一提示 */ }
  uploading.value = false
}

onMounted(() => { loadCategories(); loadPosts() })
</script>
