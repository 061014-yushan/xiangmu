<template>
  <div>
    <div class="toolbar">
      <h2 style="margin:0">领养申请审核</h2>
      <div class="spacer">
        <select v-model="q.status" style="max-width:140px" @change="load">
          <option value="">全部</option><option value="pending">待审核</option>
          <option value="approved">已通过</option><option value="rejected">已驳回</option><option value="cancelled">已取消</option>
        </select>
      </div>
    </div>
    <div class="card" style="padding:6px 0">
      <table class="table">
        <thead><tr><th>动物</th><th>申请人</th><th>理由</th><th>时间</th><th>状态</th><th>操作</th></tr></thead>
        <tbody>
          <tr v-for="it in list" :key="it.id">
            <td><router-link :to="`/animals/${it.animal_id}`">{{ it.animal_name }}</router-link></td>
            <td>{{ it.applicant_name }}<div class="muted small">{{ it.applicant_phone || '' }}</div></td>
            <td class="muted small" style="max-width:200px">{{ it.reason }}</td>
            <td class="muted small">{{ it.created_at }}</td>
            <td><StatusTag :status="it.status" /><div v-if="it.reject_reason" class="muted small">{{ it.reject_reason }}</div></td>
            <td>
              <template v-if="it.status === 'pending'">
                <button class="btn sm" @click="review(it.id, 'approve')">通过</button>
                <button class="btn ghost sm" @click="review(it.id, 'reject')">驳回</button>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
      <EmptyState v-if="!list.length" text="暂无申请" />
    </div>
    <Pagination v-if="total > q.pageSize" v-model:page="q.page" :page-size="q.pageSize" :total="total" @update:page="load" />
  </div>
</template>
<script setup>
import { reactive, ref, onMounted } from 'vue'
import { Applications } from '@/api'
import StatusTag from '@/components/StatusTag.vue'
import Pagination from '@/components/Pagination.vue'
import EmptyState from '@/components/EmptyState.vue'
const q = reactive({ status: '', page: 1, pageSize: 10 })
const list = ref([]), total = ref(0)
async function load() { const d = (await Applications.list({ ...q, status: q.status || undefined })).data; list.value = d.list; total.value = d.total }
async function review(id, action) {
  let reject_reason
  if (action === 'reject') reject_reason = prompt('驳回原因（选填）：')
  try { await Applications.review(id, action === 'approve' ? { action } : { action, reject_reason }); alert('处理完成'); load() }
  catch (e) { alert(e.message) }
}
onMounted(load)
</script>
