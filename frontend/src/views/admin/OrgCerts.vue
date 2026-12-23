<template>
  <div>
    <h2>机构认证审核</h2>
    <p class="muted small" style="margin-bottom:14px">
      审核用户在个人中心提交的「企业 / 机构认证」申请；通过后该账号即可发布救助日记的救助中心动态（宠物近照、病况、体检结果、救助进展）。
    </p>

    <div class="oc-filter">
      <div class="seg">
        <button v-for="s in STATUS" :key="s.k" :class="{ on: status === s.k }" @click="changeStatus(s.k)">
          {{ s.t }}<span v-if="s.k === 'pending' && total" class="oc-n"> {{ total }}</span>
        </button>
      </div>
    </div>

    <div v-if="loading" class="empty">加载中...</div>
    <EmptyState v-else-if="!list.length" text="暂无认证申请" icon="🏥" />
    <div v-else class="oc-list">
      <div v-for="c in list" :key="c.id" class="card oc-item">
        <div class="oc-head">
          <span class="oc-logo">🏥</span>
          <div class="oc-tt">
            <h3>{{ c.org_name }}</h3>
            <p class="muted small">
              申请人 {{ c.user_name }}（{{ c.username }}）· {{ fmtTime(c.created_at) }} 提交
            </p>
          </div>
          <span class="tag" :class="TAG[c.status]">{{ TXT[c.status] }}</span>
        </div>
        <div class="oc-facts">
          <span v-if="c.license_no">🪪 {{ c.license_no }}</span>
          <span v-if="c.contact_name">👤 {{ c.contact_name }}</span>
          <span v-if="c.contact_phone">📞 {{ c.contact_phone }}</span>
          <span v-if="c.address">📍 {{ c.address }}</span>
          <span>📱 注册手机 {{ c.user_phone || '—' }}</span>
        </div>
        <p class="oc-desc">{{ c.description }}</p>
        <p v-if="c.status !== 'pending'" class="oc-review muted small">
          审核意见：{{ c.review_note || '—' }} · {{ c.reviewer_name || '管理员' }} · {{ fmtTime(c.reviewed_at) }}
        </p>
        <div v-if="c.status === 'pending'" class="oc-act">
          <button class="btn sm" @click="review(c, 'approve')">✓ 通过认证</button>
          <button class="btn sm ghost" @click="rejectId = rejectId === c.id ? null : c.id">驳回</button>
          <div v-if="rejectId === c.id" class="oc-reject">
            <input v-model="rejectNote" maxlength="200" placeholder="驳回原因（选填）" />
            <button class="btn sm" @click="review(c, 'reject')">确认驳回</button>
          </div>
        </div>
      </div>
    </div>

    <Pagination v-if="total > q.pageSize" v-model:page="q.page" :page-size="q.pageSize" :total="total" @update:page="load" />
  </div>
</template>

<script setup>
import { reactive, ref, onMounted } from 'vue'
import { OrgCert } from '@/api'
import Pagination from '@/components/Pagination.vue'
import EmptyState from '@/components/EmptyState.vue'
import { toast } from '@/utils/toast'

const STATUS = [{ k: 'pending', t: '待审核' }, { k: 'approved', t: '已通过' }, { k: 'rejected', t: '已驳回' }, { k: '', t: '全部' }]
const TXT = { pending: '⏳ 待审核', approved: '✓ 已通过', rejected: '✕ 已驳回' }
const TAG = { pending: 'pending', approved: 'available', rejected: 'rejected' }
const q = reactive({ page: 1, pageSize: 10 })
const status = ref('pending')
const list = ref([]), total = ref(0), loading = ref(true)
const rejectId = ref(null), rejectNote = ref('')

function fmtTime(s) { return s ? String(s).slice(0, 16) : '—' }
function changeStatus(k) { status.value = k; q.page = 1; load() }
async function load() {
  loading.value = true
  try {
    const d = (await OrgCert.list({ ...q, status: status.value })).data
    list.value = d.list; total.value = d.total
  } catch { list.value = [] }
  loading.value = false
}
async function review(c, action) {
  try {
    await OrgCert.review(c.id, { action, note: action === 'reject' ? rejectNote.value : '资质核验通过，予以认证' })
    toast(action === 'approve' ? '已通过机构认证' : '已驳回申请', 'ok')
    rejectId.value = null; rejectNote.value = ''
    load()
  } catch { /* 统一提示 */ }
}
onMounted(load)
</script>
