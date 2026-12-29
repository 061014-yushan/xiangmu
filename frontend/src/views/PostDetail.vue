<template>
  <div class="pd-wrap">
    <div v-if="post" class="card pd-article">
      <div v-if="post.image_path" class="pd-cover" @click="viewer = post.image_path">
        <img :src="post.image_path" :alt="post.title" />
        <span class="pd-zoom">点击看大图</span>
      </div>
      <div v-else class="pd-cover pd-cover-empty">{{ EMOJI[post.category] || '🐾' }}</div>

      <div class="pd-body">
        <div class="post-tags">
          <span class="chip">{{ EMOJI[post.category] || '🐾' }} {{ post.category }}</span>
          <span v-if="post.category_src === 'ai'" class="tag rescuing">🔍 AI 图片识别</span>
          <template v-if="post.tags">
            <span v-for="t in post.tags.split(',')" :key="t" v-show="t" class="chip">#{{ t }}</span>
          </template>
        </div>
        <h1 class="pd-title">{{ post.title }}</h1>
        <p v-if="post.content" class="pd-content">{{ post.content }}</p>

        <div class="post-meta pd-meta">
          <span class="avatar">{{ (post.author_name || '?').slice(0, 1) }}</span>
          <router-link :to="'/users/' + post.author_id" class="prof-author">{{ post.author_name }}</router-link>
          <span v-if="post.author_followers != null" class="author-fans" :title="post.author_name + ' 的粉丝数'">{{ post.author_followers }} 粉丝</span>
          <template v-if="auth.user?.id !== post.author_id">
            <button
              type="button" class="follow-mini" :class="{ on: !!followingSet[post.author_id] }"
              :disabled="!!followBusy[post.author_id]" @click="toggleFollow(post.author_id)"
            >{{ followingSet[post.author_id] ? '已关注' : '+ 关注' }}</button>
            <button type="button" class="msg-mini" @click="openChat(post.author_id)">💬 私信</button>
          </template>
          <span class="muted">{{ fmtTime(post.created_at) }}</span>
          <span class="post-acts pd-counts">
            <button type="button" class="act-btn" title="写评论" @click="focusComment">💬 {{ comments.length }}</button>
            <button type="button" class="act-btn" :class="{ liked: !!liked }" title="点赞 / 取消点赞" @click="doLike">
              {{ liked ? '❤️' : '🤍' }} {{ post.likes }}
            </button>
            <button type="button" class="act-btn" :class="{ liked: !!favorited }" title="收藏 / 取消收藏" @click="doFavorite">
              {{ favorited ? '⭐' : '☆' }} {{ post.favorites || 0 }}
            </button>
          </span>
        </div>
      </div>
    </div>
    <div v-else-if="loading" class="card empty">加载中…</div>
    <div v-else class="card empty">
      <div class="ico">🐾</div>
      这条动态不存在或已被删除
    </div>

    <!-- 评论区与底部互动 -->
    <div v-if="post" id="comments" class="card pd-comments">
      <div class="pd-c-head">
        <b>💬 评论 <em>{{ comments.length }}</em></b>
        <span class="muted small">🔥 按热度排序 · 新评论与高赞评论靠前，久无互动的评论会逐渐下沉</span>
      </div>

      <div class="comments pd-clist">
        <div v-for="(c, ci) in comments" :key="c.id" class="comment" :class="{ 'c-hot': ci === 0 && c.likes > 0 && !isFolded(c), 'c-folded': isFolded(c) }">
          <span class="avatar">{{ (c.author_name || '?').slice(0, 1) }}</span>
          <div class="c-main">
            <div class="c-name">
              <router-link :to="'/users/' + c.author_id" class="prof-author c-author">{{ c.author_name }}</router-link>
              <span v-if="isMine(c)" class="c-mine">我</span>
              <template v-if="!isFolded(c)">
                <span v-if="ci === 0 && c.likes > 0" class="c-hot-tag">🔥 热门</span>
                <span v-else-if="isFresh(c)" class="c-new-tag">新</span>
              </template>
              <span class="muted">· {{ fmtTime(c.created_at) }}</span>
            </div>
            <template v-if="!isFolded(c)">
              <p class="c-text">{{ c.content }}</p>
              <div class="c-acts">
                <button type="button" class="c-like" :class="{ liked: !!cLiked[c.id] }" :aria-pressed="!!cLiked[c.id]" :title="cLiked[c.id] ? '取消点赞' : '点赞这条评论'" @click.stop="likeComment(c)">
                  <svg class="c-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
                  {{ c.likes || 0 }}
                </button>
                <button v-if="!isMine(c)" type="button" class="c-like c-dislike" :class="{ disliked: !!cDisliked[c.id], breaking: !!cBreaking[c.id] }" :aria-pressed="!!cDisliked[c.id]" :title="cDisliked[c.id] ? '取消不感兴趣，恢复显示' : '不感兴趣，折叠这条评论'" @click.stop="toggleDislike(c)">
                  <svg class="c-ic c-ic-broken" viewBox="0 0 24 24" aria-hidden="true">
                    <path class="c-half c-half-l" d="M12 5.2C10.6 3.6 9.2 3 7.4 3A5.4 5.4 0 0 0 2 8.4c0 2.3 1.5 4 3 5.5l7 7 0.9-4-2.1-2.6 2.4-2.8-2.4-3.2Z"/>
                    <path class="c-half c-half-r" d="M12 5.2c1.4-1.6 2.8-2.2 4.6-2.2A5.4 5.4 0 0 1 22 8.4c0 2.3-1.5 4-3 5.5l-7 7 0.9-4-2.1-2.6 2.4-2.8-2.4-3.2Z"/>
                  </svg>
                  不感兴趣
                </button>
                <button v-if="isMine(c)" type="button" class="c-del-text" @click="delTarget = c">删除</button>
              </div>
            </template>
            <div v-else class="c-fold-bar">
              <span class="c-fold-tip">
                <svg class="c-ic c-ic-fallen" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 5.2C10.6 3.6 9.2 3 7.4 3A5.4 5.4 0 0 0 2 8.4c0 2.3 1.5 4 3 5.5l7 7 0.9-4-2.1-2.6 2.4-2.8-2.4-3.2Z"/>
                  <path d="M12 5.2c1.4-1.6 2.8-2.2 4.6-2.2A5.4 5.4 0 0 1 22 8.4c0 2.3-1.5 4-3 5.5l-7 7 0.9-4-2.1-2.6 2.4-2.8-2.4-3.2Z"/>
                </svg>
                已折叠不感兴趣的评论
              </span>
              <button type="button" class="c-fold-btn" @click.stop="cExpanded[c.id] = true">展开</button>
              <button type="button" class="c-fold-btn strong" @click.stop="toggleDislike(c)">取消不感兴趣</button>
            </div>
          </div>
        </div>
        <div v-if="!comments.length" class="muted small">还没有评论，来说点什么吧～</div>
      </div>

      <div class="pd-bottom">
        <div v-if="auth.isLoggedIn && auth.verified" class="pd-input-row">
          <input ref="commentInput" v-model="cText" :class="{ 'input-flash': inputFlash }" placeholder="友善评论，给毛孩一点温暖…" maxlength="300" @keyup.enter="doComment" />
          <button class="btn" :disabled="!cText.trim() || sending" @click="doComment">{{ sending ? '发送中…' : '发表评论' }}</button>
        </div>
        <div v-else class="muted small pd-login-tip">
          <template v-if="auth.isLoggedIn">完成实名认证后可评论　<router-link to="/verify">去实名 →</router-link></template>
          <template v-else>登录并完成实名认证后可评论　<router-link to="/login">去登录 →</router-link></template>
        </div>
      </div>
    </div>

    <!-- 删除评论确认弹窗 -->
    <div v-if="delTarget" class="modal-mask" @click.self="delTarget = null">
      <div class="modal confirm-modal">
        <div class="confirm-ico">🗑️</div>
        <h3>是否要删除该条评论</h3>
        <p class="m-sub" style="margin:6px 0 0;color:var(--muted);font-size:13px">删除后不可恢复，请确认后再操作。</p>
        <div class="m-foot">
          <button type="button" class="btn ghost" @click="delTarget = null">取消</button>
          <button type="button" class="btn" :disabled="deleting" @click="confirmDel">{{ deleting ? '删除中…' : '确认' }}</button>
        </div>
      </div>
    </div>

    <!-- 大图查看 -->
    <div v-if="viewer" class="img-viewer" @click="viewer = ''"><img :src="viewer" /></div>
  </div>
</template>

<script setup>
import { ref, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { Community, Social } from '@/api'
import { toast } from '@/utils/toast'

const EMOJI = { 猫咪: '🐱', 狗狗: '🐶', 兔子: '🐰', 鸟类: '🐦', 爬宠: '🦎', 其他: '🐾' }
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const post = ref(null)
const comments = ref([])
const loading = ref(true)
const liked = ref(false)
const liking = ref(false)
const favorited = ref(false)
const favoriting = ref(false)
const cText = ref('')
const sending = ref(false)
const cLiked = ref({})
const cDisliked = ref({})
const cExpanded = ref({})
const cBreaking = ref({})
const cBreakTimers = {}
const delTarget = ref(null)
const deleting = ref(false)
const viewer = ref('')
const commentInput = ref(null)
const inputFlash = ref(false)
let flashTimer = null
const followingSet = ref({})
const followBusy = ref({})

function fmtTime(s) {
  if (!s) return ''
  const d = new Date(String(s).replace(' ', 'T'))
  if (isNaN(d.getTime())) return s
  const diff = (Date.now() - d) / 1000
  if (diff < 60) return '刚刚'
  if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前'
  if (diff < 86400) return Math.floor(diff / 3600) + ' 小时前'
  return String(s).slice(5, 16).replace('T', ' ')
}
function isFresh(c) {
  const t = new Date(String(c.created_at).replace(' ', 'T')).getTime()
  return !isNaN(t) && (Date.now() - t) < 30 * 60 * 1000
}
function loginRedirect() {
  return { path: '/login', query: { redirect: route.fullPath } }
}

async function load() {
  loading.value = true
  post.value = null
  comments.value = []
  try {
    const d = (await Community.post(route.params.id)).data
    post.value = d.post
    applyComments(d.comments || [])
    liked.value = !!d.post.liked
    favorited.value = !!d.post.favorited
  } catch (e) {
    toast(e.message || '动态加载失败')
  } finally {
    loading.value = false
  }
}

// 点赞 / 收藏：先即时切换界面，再按序同步到服务端；快速连点也不丢状态
let likeSeq = 0
let favSeq = 0
let likeChain = Promise.resolve()
let favChain = Promise.resolve()
async function doLike() {
  if (!auth.isLoggedIn) { router.push(loginRedirect()); return }
  const seq = ++likeSeq
  const optimistic = !liked.value
  liked.value = optimistic
  post.value.likes = Math.max(0, Number(post.value.likes || 0) + (optimistic ? 1 : -1))
  likeChain = likeChain.then(async () => {
    try {
      const d = (await Community.like(post.value.id)).data
      if (seq === likeSeq) { liked.value = !!d.liked; post.value.likes = d.likes }
    } catch {
      if (seq === likeSeq) {
        liked.value = !optimistic
        post.value.likes = Math.max(0, Number(post.value.likes || 0) + (optimistic ? -1 : 1))
      }
    }
  })
}
async function doFavorite() {
  if (!auth.isLoggedIn) { router.push(loginRedirect()); return }
  const seq = ++favSeq
  const optimistic = !favorited.value
  favorited.value = optimistic
  post.value.favorites = Math.max(0, Number(post.value.favorites || 0) + (optimistic ? 1 : -1))
  favChain = favChain.then(async () => {
    try {
      const d = (await Community.favorite(post.value.id)).data
      if (seq === favSeq) { favorited.value = !!d.favorited; post.value.favorites = d.favorites }
      toast(d.favorited ? '已收藏，可在个人主页查看' : '已取消收藏', 'ok')
    } catch {
      if (seq === favSeq) {
        favorited.value = !optimistic
        post.value.favorites = Math.max(0, Number(post.value.favorites || 0) + (optimistic ? -1 : 1))
      }
    }
  })
}
function focusComment() {
  const el = commentInput.value
  if (!el) {
    // 未登录或未实名时没有输入框，滚动到评论区提示
    const box = document.getElementById('comments')
    if (box) box.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return
  }
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  setTimeout(() => {
    el.focus({ preventScroll: true })
    inputFlash.value = false
    if (flashTimer) clearTimeout(flashTimer)
    // 重启动画
    requestAnimationFrame(() => {
      inputFlash.value = true
      flashTimer = setTimeout(() => { inputFlash.value = false }, 1600)
    })
  }, 260)
}

async function doComment() {
  const text = cText.value.trim()
  if (!text || sending.value) return
  sending.value = true
  try {
    const d = (await Community.comment(post.value.id, { content: text })).data
    cText.value = ''
    applyComments(d.comments || [])
    post.value.comments = comments.value.length
    toast('评论已发布', 'ok')
    setTimeout(() => {
      const el = document.getElementById('comments')
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }, 50)
  } catch { /* 统一提示 */ }
  sending.value = false
}
// 评论点赞 / 不感兴趣：点一下即切换（乐观更新），按评论串行同步，失败回滚；不整页重拉、不打乱当前顺序
const cActSeq = {}
const cActChain = {}
function isMine(c) {
  return !!(auth.user && auth.user.id === c.author_id)
}
function isFolded(c) {
  return !!cDisliked.value[c.id] && !cExpanded.value[c.id] && !cBreaking.value[c.id]
}
function clearBreak(id) {
  if (cBreakTimers[id]) { clearTimeout(cBreakTimers[id]); delete cBreakTimers[id] }
  if (cBreaking.value[id]) cBreaking.value[id] = false
}
function applyComments(list) {
  comments.value = list
  const liked = {}
  const disliked = {}
  for (const c of list) {
    liked[c.id] = !!c.liked
    disliked[c.id] = !!c.disliked
  }
  for (const k of Object.keys(cBreakTimers)) clearBreak(k)
  cLiked.value = liked
  cDisliked.value = disliked
  cExpanded.value = {}
  cBreaking.value = {}
}
// 通用：先改本地状态，再把「切换点赞 / 取消点赞 / 切换不感兴趣 / 取消不感兴趣」串行发给服务端
function syncCommentAct(c, kind, optimisticApply) {
  const id = c.id
  const seq = (cActSeq[id] = (cActSeq[id] || 0) + 1)
  const prev = { liked: !!cLiked.value[id], disliked: !!cDisliked.value[id], likes: Number(c.likes || 0) }
  optimisticApply()
  cActChain[id] = (cActChain[id] || Promise.resolve()).then(async () => {
    try {
      const d = (await (kind === 'like'
        ? Community.likeComment(post.value.id, id)
        : Community.dislikeComment(post.value.id, id))).data
      if (seq === cActSeq[id]) {
        cLiked.value[id] = !!d.liked
        cDisliked.value[id] = !!d.disliked
        if (!d.disliked) clearBreak(id)
        else cExpanded.value[id] = false
        const target = comments.value.find((x) => x.id === id)
        if (target) target.likes = d.likes
      }
    } catch {
      if (seq === cActSeq[id]) {
        cLiked.value[id] = prev.liked
        cDisliked.value[id] = prev.disliked
        const target = comments.value.find((x) => x.id === id)
        if (target) target.likes = prev.likes
      }
    }
  })
}
function likeComment(c) {
  if (!auth.isLoggedIn) { router.push(loginRedirect()); return }
  syncCommentAct(c, 'like', () => {
    const id = c.id
    const next = !cLiked.value[id]
    const wasDisliked = !!cDisliked.value[id]
    cLiked.value[id] = next
    if (next) {
      // 点赞会同时取消「不感兴趣」，并展开被折叠的评论
      if (wasDisliked) { clearBreak(id); cDisliked.value[id] = false; cExpanded.value[id] = false }
      c.likes = Math.max(0, Number(c.likes || 0) + 1)
    } else {
      c.likes = Math.max(0, Number(c.likes || 0) - 1)
    }
  })
}
function toggleDislike(c) {
  if (!auth.isLoggedIn) { router.push(loginRedirect()); return }
  syncCommentAct(c, 'dislike', () => {
    const id = c.id
    const next = !cDisliked.value[id]
    const wasLiked = !!cLiked.value[id]
    cDisliked.value[id] = next
    // 取消后恢复显示
    cExpanded.value[id] = false
    if (next) {
      // 不感兴趣会同时取消点赞
      if (wasLiked) {
        cLiked.value[id] = false
        c.likes = Math.max(0, Number(c.likes || 0) - 1)
      }
      // 先播放「两半心倒地」动画，动画结束再把评论折叠起来
      clearBreak(id)
      cBreaking.value[id] = true
      cBreakTimers[id] = setTimeout(() => {
        delete cBreakTimers[id]
        cBreaking.value[id] = false
      }, 620)
    } else {
      clearBreak(id)
    }
  })
}
async function confirmDel() {
  if (!delTarget.value) return
  deleting.value = true
  try {
    const d = (await Community.delComment(post.value.id, delTarget.value.id)).data
    applyComments(d.comments || [])
    post.value.comments = comments.value.length
    delTarget.value = null
    toast('评论已删除', 'ok')
  } catch { /* 统一提示 */ }
  deleting.value = false
}

// ---------- 关注 / 私信（与社区列表一致） ----------
async function loadFollowing() {
  if (!auth.isLoggedIn) { followingSet.value = {}; return }
  try {
    const d = (await Social.myFollowingIds()).data
    const map = {}
    for (const id of d.ids || []) map[id] = true
    followingSet.value = map
  } catch { /* 静默 */ }
}
async function toggleFollow(uid) {
  if (!auth.isLoggedIn) { router.push(loginRedirect()); return }
  if (followBusy.value[uid]) return
  followBusy.value[uid] = true
  try {
    const followed = !!followingSet.value[uid]
    const d = followed ? (await Social.unfollow(uid)).data : (await Social.follow(uid)).data
    followingSet.value = { ...followingSet.value, [uid]: !!d.following }
    if (d.following) toast(d.relation?.mutual ? '已回关，你们可以无限畅聊了' : '已关注，可以给 TA 发私信了', 'ok')
    else toast('已取消关注', 'ok')
  } catch { /* 统一提示 */ }
  followBusy.value[uid] = false
}
async function openChat(uid) {
  if (!auth.isLoggedIn) { router.push(loginRedirect()); return }
  if (!followingSet.value[uid]) {
    try {
      await Social.follow(uid)
      followingSet.value = { ...followingSet.value, [uid]: true }
      toast('已关注对方，发条消息聊聊吧', 'ok')
    } catch { return }
  }
  router.push({ path: '/messages', query: { to: String(uid) } })
}

watch(() => route.params.id, () => { load(); loadFollowing() })
onMounted(() => { load(); loadFollowing() })
</script>
