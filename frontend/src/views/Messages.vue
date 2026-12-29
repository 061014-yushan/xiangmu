<template>
  <div class="msg-page">
    <div class="upd-hero msg-hero">
      <div class="upd-hero-ico">💬</div>
      <div>
        <h2>私信 · 深度交流</h2>
        <p>关注 TA 后可以发私信；单向关注时一次只能发 1 条，等对方回复后才能继续；互相关注后不限条数</p>
      </div>
    </div>

    <div class="msg-shell card">
      <!-- 左：会话列表 -->
      <aside class="msg-side" :class="{ 'm-hide': !!activeId }">
        <div class="msg-side-head">
          <b>💬 会话</b>
          <span class="muted small">{{ conversations.length }} 个</span>
        </div>
        <div v-if="convLoading && !conversations.length" class="msg-side-empty">加载中...</div>
        <div v-else-if="!conversations.length" class="msg-side-empty">
          <div class="msg-side-emoji">📭</div>
          还没有私信
          <span class="muted small">去社区看看感兴趣的帖子，关注作者并私信 TA 吧～</span>
        </div>
        <div v-else class="conv-list">
          <button
            v-for="c in conversations" :key="c.user.id" type="button"
            class="conv-item" :class="{ active: activeId === c.user.id }"
            @click="openChat(c.user.id)"
          >
            <span class="avatar conv-avatar">
              <img v-if="c.user.avatar" :src="assetUrl(c.user.avatar)" :alt="c.user.name" />
              <template v-else>{{ (c.user.name || 'U').slice(0, 1) }}</template>
            </span>
            <span class="conv-main">
              <span class="conv-top">
                <b class="conv-name">{{ c.user.name }}</b>
                <span v-if="c.mutual" class="conv-tag">互关</span>
                <span class="conv-time">{{ fmtRelative(c.last_message.created_at) }}</span>
              </span>
              <span class="conv-bottom">
                <span class="conv-last">
                  <template v-if="c.last_message.sender_id === myId">我：</template>{{ c.last_message.content }}
                </span>
                <span v-if="c.unread" class="conv-unread">{{ c.unread > 99 ? '99+' : c.unread }}</span>
              </span>
            </span>
          </button>
        </div>
      </aside>

      <!-- 右：聊天窗口 -->
      <section class="msg-main" :class="{ 'm-show': !!activeId }">
        <template v-if="chatUser">
          <header class="chat-head">
            <button type="button" class="chat-back" title="返回会话列表" @click="backToList">←</button>
            <span class="avatar chat-avatar">
              <img v-if="chatUser.avatar" :src="assetUrl(chatUser.avatar)" :alt="chatUser.name" />
              <template v-else>{{ (chatUser.name || 'U').slice(0, 1) }}</template>
            </span>
            <div class="chat-who">
              <div class="chat-name">
                <router-link :to="'/users/' + chatUser.id" class="prof-author">{{ chatUser.name }}</router-link>
                <span class="chip">{{ ROLE[chatUser.role] || chatUser.role }}</span>
                <span v-if="chatUser.verified" class="badge-verified">✓ 已实名</span>
                <span v-if="chatUser.org_verified" class="badge-org" :title="chatUser.org_name">🏥 {{ chatUser.org_name || '认证机构' }}</span>
              </div>
              <div class="chat-rel muted small">{{ relText }}</div>
            </div>
            <div class="chat-head-acts">
              <router-link :to="'/users/' + chatUser.id" class="btn sm ghost">主页</router-link>
              <button v-if="!relation.is_following" type="button" class="btn sm" :disabled="followBusy" @click="followActive">
                {{ relation.follows_me ? '回关 TA' : '+ 关注' }}
              </button>
              <button v-else type="button" class="btn sm ghost" :disabled="followBusy" title="点击取消关注" @click="unfollowActive">已关注</button>
            </div>
          </header>

          <!-- 关系与额度提示条 -->
          <div class="chat-rule" :class="rule.cls">
            <span class="chat-rule-ico">{{ rule.ico }}</span>
            <span class="chat-rule-text">{{ rule.text }}</span>
            <button v-if="!relation.is_following" type="button" class="btn sm" :disabled="followBusy" @click="followActive">
              {{ relation.follows_me ? '回关 TA' : '关注 TA' }}
            </button>
          </div>

          <!-- 消息气泡 -->
          <div ref="bodyRef" class="chat-body">
            <div v-if="chatLoading && !messages.length" class="chat-empty">加载中...</div>
            <div v-else-if="!messages.length" class="chat-empty">
              <div class="chat-empty-emoji">👋</div>
              {{ emptyText }}
            </div>
            <template v-for="(m, i) in messages" :key="m.id">
              <div v-if="showTimeDivider(i)" class="chat-time-divider"><span>{{ fmtChatTime(m.created_at) }}</span></div>
              <div class="bubble-row" :class="{ mine: m.sender_id === myId, failed: m.failed }">
                <span v-if="m.sender_id !== myId" class="avatar bubble-avatar">
                  <img v-if="chatUser.avatar" :src="assetUrl(chatUser.avatar)" :alt="chatUser.name" />
                  <template v-else>{{ (chatUser.name || 'U').slice(0, 1) }}</template>
                </span>
                <span v-if="m.failed" class="bubble-fail-ico" title="未送达">!</span>
                <div class="bubble" :class="{ mine: m.sender_id === myId, failed: m.failed }">
                  <div class="bubble-text">{{ m.content }}</div>
                  <div v-if="m.sender_id === myId && !m.failed && i === lastMineIndex" class="bubble-read">{{ m.is_read ? '已读' : '未读' }}</div>
                </div>
              </div>
              <div v-if="m.failed" class="bubble-fail-note">{{ m.failNote || '对方回复前只能发送一条信息' }}</div>
            </template>
          </div>

          <!-- 输入区 -->
          <footer class="chat-input">
            <textarea
              ref="inputRef" v-model="draft" class="chat-textarea" rows="2" maxlength="500"
              :disabled="!inputEnabled || sending" :placeholder="inputPlaceholder"
              @keydown.enter.exact.prevent="send"
            ></textarea>
            <div class="chat-input-foot">
              <span class="muted small">{{ inputHint }}</span>
              <button type="button" class="btn sm" :disabled="!canSendNow" @click="send">
                {{ sending ? '发送中…' : '发送' }}
              </button>
            </div>
          </footer>
        </template>

        <div v-else class="chat-placeholder">
          <div class="chat-placeholder-emoji">💌</div>
          <h3>选一个会话，开始深度交流</h3>
          <p class="muted small">在社区里看到感兴趣的帖子，可以点作者旁边的「关注」和「私信」；<br/>单向关注时一次只能发 1 条，等对方回复后才能继续；互相关注后就能无限畅聊。</p>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useMessageStore } from '@/stores/messages'
import { Messages, Social } from '@/api'
import { ROLE } from '@/utils/labels'
import { fmtRelative, fmtChatTime, parseTime } from '@/utils/time'
import { toast } from '@/utils/toast'
import { assetUrl } from '@/utils/assets'

const auth = useAuthStore()
const msgStore = useMessageStore()
const route = useRoute()
const router = useRouter()

const myId = computed(() => Number(auth.user?.id || 0))
const conversations = ref([])
const convLoading = ref(true)
const activeId = ref(0)
const chatUser = ref(null)
const relation = ref({
  is_following: false, follows_me: false, mutual: false,
  sent_count: 0, has_received: false, last_sender: null,
  remaining: 0, can_send: false, reason: 'need_follow'
})
const messages = ref([])
const draft = ref('')
const sending = ref(false)
const followBusy = ref(false)
const chatLoading = ref(false)
const bodyRef = ref(null)
const inputRef = ref(null)

let pollTimer = null
let loadSeq = 0

const rule = computed(() => {
  const r = relation.value
  if (r.mutual) return { cls: 'ok', ico: '🤝', text: '你们已互相关注（双向关注），不限消息条数' }
  if (r.can_send) {
    if (r.is_following) return { cls: 'info', ico: '💡', text: '单向关注中：一次只能发 1 条，对方回复后你才能继续发送；互关后不限条数' }
    return { cls: 'info', ico: '💬', text: '对方给你发了消息，你可以直接回复；一次 1 条，互关后不限条数' }
  }
  if (r.reason === 'waiting_reply') return { cls: 'warn', ico: '⏳', text: '你已发送消息，等待对方回复后才能继续发送' }
  if (r.reason === 'follow_back') return { cls: 'warn', ico: '👋', text: '对方关注了你。回关后即可给 TA 发消息，并无限畅聊' }
  if (r.reason === 'need_follow') return { cls: 'info', ico: '➕', text: '关注对方后即可发送私信；单向关注时一次 1 条，等对方回复后继续' }
  return { cls: 'info', ico: '💡', text: '关注对方后即可发送私信' }
})

const relText = computed(() => {
  const r = relation.value
  if (r.mutual) return '已互相关注（双向）· 不限条数'
  if (r.is_following) return '你已关注 TA（单向）'
  if (r.follows_me) return 'TA 关注了你（单向）· 回关后不限条数'
  return '你们还没有互相关注'
})

const inputHint = computed(() => {
  const r = relation.value
  if (r.can_send) return 'Enter 发送，Shift + Enter 换行'
  if (r.reason === 'waiting_reply') return 'Enter 发送，Shift + Enter 换行'
  if (r.follows_me) return '回复对方，或回关 TA 后无限畅聊'
  return '关注对方后才能发送私信'
})

// 等待对方回复时仍可输入与发送，只是发出去的消息不会送达（气泡旁显示红色感叹号）
const waitingReply = computed(() => relation.value.reason === 'waiting_reply' && !relation.value.can_send)
const inputEnabled = computed(() => relation.value.can_send || waitingReply.value)

const inputPlaceholder = computed(() => {
  const r = relation.value
  if (r.can_send || waitingReply.value) return '写下你想说的话，友善交流…'
  return inputHint.value
})

const emptyText = computed(() => {
  const r = relation.value
  if (r.can_send) return '还没有消息，打个招呼吧～'
  if (r.reason === 'waiting_reply') return '你已发送消息，等待对方回复后继续交流'
  if (r.follows_me) return '回关对方后就可以给 TA 发消息了'
  return '关注对方后，就可以给 TA 发第一条消息了'
})

const canSendNow = computed(() => inputEnabled.value && !sending.value && !!draft.value.trim())

const lastMineIndex = computed(() => {
  for (let i = messages.value.length - 1; i >= 0; i--) {
    if (messages.value[i].sender_id === myId.value) return i
  }
  return -1
})

function showTimeDivider(i) {
  if (i === 0) return true
  const a = parseTime(messages.value[i - 1]?.created_at)
  const b = parseTime(messages.value[i]?.created_at)
  if (!a || !b) return false
  return b.getTime() - a.getTime() > 10 * 60 * 1000
}

function scrollBottom() {
  nextTick(() => {
    if (bodyRef.value) bodyRef.value.scrollTop = bodyRef.value.scrollHeight
  })
}

async function loadConversations() {
  try {
    const d = (await Messages.conversations()).data
    conversations.value = d.list || []
  } catch { /* 统一提示 */ }
  convLoading.value = false
}

async function loadChat(userId, opts = {}) {
  const id = Number(userId)
  const seq = ++loadSeq
  activeId.value = id
  if (!opts.silent) {
    chatLoading.value = true
    if (!chatUser.value || Number(chatUser.value.id) !== id) {
      chatUser.value = null
      messages.value = []
    }
  }
  try {
    const d = (await Messages.with(id)).data
    if (seq !== loadSeq) return
    const prevList = messages.value.filter((m) => !m.failed)
    const prevLast = prevList[prevList.length - 1]?.id
    const nextLast = d.messages[d.messages.length - 1]?.id
    const changed = !opts.silent || d.messages.length !== prevList.length || nextLast !== prevLast
    // 轮询刷新时保留本地未送达的提示气泡，直到对方回复（恢复可发送）或切换会话
    const locals = opts.silent ? messages.value.filter((m) => m.failed) : []
    const keepLocals = locals.length && d.relation.reason === 'waiting_reply' && !d.relation.can_send
    chatUser.value = d.user
    relation.value = d.relation
    messages.value = keepLocals ? [...d.messages, ...locals] : d.messages
    if (changed) scrollBottom()
    await Promise.all([loadConversations(), msgStore.refresh()])
  } catch {
    if (seq !== loadSeq) return
    if (!opts.silent) {
      activeId.value = 0
      chatUser.value = null
      messages.value = []
      if (route.query.to) router.replace({ path: '/messages' })
    }
  } finally {
    if (seq === loadSeq) chatLoading.value = false
  }
}

function openChat(userId) {
  if (Number(route.query.to) === Number(userId)) return
  router.push({ path: '/messages', query: { to: String(userId) } })
}

function backToList() {
  router.replace({ path: '/messages' })
}

async function followActive() {
  if (!chatUser.value || followBusy.value) return
  followBusy.value = true
  try {
    const d = (await Social.follow(chatUser.value.id)).data
    relation.value = d.relation
    toast(d.relation.mutual ? '已回关，现在可以无限畅聊了' : '已关注对方，现在可以给 TA 发第一条消息了', 'ok')
    await loadConversations()
    nextTick(() => { if (relation.value.can_send && inputRef.value) inputRef.value.focus() })
  } catch { /* 统一提示 */ }
  followBusy.value = false
}

async function unfollowActive() {
  if (!chatUser.value || followBusy.value) return
  followBusy.value = true
  try {
    const d = (await Social.unfollow(chatUser.value.id)).data
    relation.value = d.relation
    toast('已取消关注', 'ok')
    await loadConversations()
  } catch { /* 统一提示 */ }
  followBusy.value = false
}

function pushUnsent(text) {
  messages.value.push({
    id: 'local-fail-' + Date.now(),
    sender_id: myId.value,
    receiver_id: activeId.value,
    content: text,
    created_at: new Date().toISOString(),
    is_read: false,
    failed: true,
    failNote: '对方回复前只能发送一条信息'
  })
  draft.value = ''
  scrollBottom()
}

async function send() {
  if (!canSendNow.value) return
  const text = draft.value.trim()
  if (!text) return
  // 非互关且对方尚未回复：仍然允许编辑并点发送，但这条消息不会真正送达，
  // 气泡旁显示红色感叹号，下方提示「对方回复前只能发送一条信息」
  if (!relation.value.can_send) {
    if (relation.value.reason === 'waiting_reply') pushUnsent(text)
    return
  }
  sending.value = true
  try {
    const d = (await Messages.send({ receiver_id: activeId.value, content: text })).data
    messages.value.push(d.message)
    relation.value = d.relation
    draft.value = ''
    scrollBottom()
    await loadConversations()
  } catch {
    // 发送失败：如果是等待回复状态，按本地未送达气泡展示
    if (relation.value.reason === 'waiting_reply') pushUnsent(text)
    // 静默同步一次最新状态（如额度已用完 / 关注关系变化）
    loadChat(activeId.value, { silent: true })
  }
  sending.value = false
}

watch(() => route.query.to, (to) => {
  const id = parseInt(to)
  if (id && id === myId.value) {
    toast('不能给自己发私信')
    router.replace({ path: '/messages' })
    return
  }
  if (id) loadChat(id)
  else {
    loadSeq++
    activeId.value = 0
    chatUser.value = null
    messages.value = []
    draft.value = ''
    chatLoading.value = false
  }
}, { immediate: true })

onMounted(() => {
  loadConversations()
  msgStore.refresh()
  pollTimer = setInterval(() => {
    if (document.hidden || !activeId.value || sending.value || chatLoading.value) return
    loadChat(activeId.value, { silent: true })
  }, 6000)
})

onBeforeUnmount(() => {
  if (pollTimer) clearInterval(pollTimer)
  loadSeq++
})
</script>
