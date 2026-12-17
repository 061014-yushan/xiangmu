<template>
  <div>
    <div class="toolbar">
      <h2 style="margin:0">回访管理</h2>
      <div class="spacer">
        <label class="small" style="display:inline-flex;align-items:center;gap:6px;margin:0">
          <input type="checkbox" v-model="dueOnly" style="width:auto" @change="load" /> 只看待回访（已到期）
        </label>
      </div>
    </div>
    <div class="alert warn" v-if="dueOnly">以下回访已到期且未完成，请尽快联系领养人。</div>
    <div class="card" style="padding:6px 0">
      <table class="table">
        <thead><tr><th>动物</th><th>领养人</th><th>应回访</th><th>状态</th><th>操作</th></tr></thead>
        <tbody>
          <tr v-for="f in list" :key="f.id">
            <td><router-link :to="`/animals/${f.aid}`">{{ f.animal_name }}</router-link></td>
            <td>{{ f.adopter || '—' }}</td>
            <td class="muted small">{{ f.due_date }}<div v-if="f.done_date" class="small" style="color:var(--ok)">已于 {{ f.done_date }} 回访</div></td>
            <td>
              <span v-if="f.done_date" class="tag" :class="f.result === 'normal' ? 'available' : f.result === 'lost' ? 'rejected' : 'pending'">{{ RESULT[f.result] || '已回访' }}</span>
              <span v-else class="tag pending">待回访</span>
            </td>
            <td>
              <button v-if="!f.done_date" class="btn sm" @click="open(f)">登记回访</button>
              <span v-else class="muted small">{{ f.note || '' }}</span>
            </td>
          </tr>
        </tbody>
      </table>
      <EmptyState v-if="!list.length" text="暂无回访任务" />
    </div>
    <Pagination v-if="total > q.pageSize" v-model:page="q.page" :page-size="q.pageSize" :total="total" @update:page="load" />

    <div v-if="show" class="card" style="padding:20px;margin-top:18px">
      <h3>登记回访结果</h3>
      <label>结果</label>
      <select v-model="form.result"><option value="normal">正常</option><option value="follow">需跟进</option><option value="lost">失联</option></select>
      <label>备注</label><textarea v-model="form.note" placeholder="回访情况记录"></textarea>
      <p v-if="form.result === 'follow'" class="muted small">选择「需跟进」将自动创建 14 天后的下一次回访。</p>
      <div style="margin-top:16px;display:flex;gap:10px">
        <button class="btn" @click="save">保存</button>
        <button class="btn ghost" @click="show = false">取消</button>
      </div>
    </div>
  </div>
</template>
<script setup>
import { reactive, ref, onMounted } from 'vue'
import { Followups } from '@/api'
import Pagination from '@/components/Pagination.vue'
import EmptyState from '@/components/EmptyState.vue'
import { RESULT } from '@/utils/labels'
const q = reactive({ page: 1, pageSize: 10 })
const dueOnly = ref(true)
const list = ref([]), total = ref(0), show = ref(false)
const form = reactive({ id: null, result: 'normal', note: '' })
async function load() { const d = (await Followups.list({ ...q, due: dueOnly.value ? 1 : undefined })).data; list.value = d.list; total.value = d.total }
function open(f) { Object.assign(form, { id: f.id, result: 'normal', note: '' }); show.value = true }
async function save() { try { await Followups.update(form.id, form); show.value = false; load() } catch (e) { alert(e.message) } }
onMounted(load)
</script>
