<template>
  <div>
    <div class="toolbar">
      <h2 style="margin:0">动物档案</h2>
      <div class="spacer"><button class="btn" @click="open()">+ 新增动物</button></div>
    </div>
    <div class="card" style="padding:6px 0">
      <table class="table">
        <thead><tr><th>名称</th><th>类型</th><th>状态</th><th>地点</th><th>疫苗/绝育</th><th>操作</th></tr></thead>
        <tbody>
          <tr v-for="a in list" :key="a.id">
            <td>{{ a.name }}</td><td>{{ a.type === 'dog' ? '狗' : '猫' }}</td>
            <td><StatusTag :status="a.status" /></td>
            <td class="muted small">{{ a.found_location || '—' }}</td>
            <td class="small muted">{{ a.vaccinated ? '苗' : '—' }} / {{ a.neutered ? '绝' : '—' }}</td>
            <td>
              <button class="btn ghost sm" @click="open(a)">编辑</button>
              <button class="btn ghost sm" @click="del(a)">删除</button>
            </td>
          </tr>
        </tbody>
      </table>
      <EmptyState v-if="!list.length" text="暂无动物档案" />
    </div>
    <Pagination v-if="total > q.pageSize" v-model:page="q.page" :page-size="q.pageSize" :total="total" @update:page="load" />

    <div v-if="show" class="card" style="padding:20px;margin-top:18px">
      <h3>{{ form.id ? '编辑动物' : '新增动物' }}</h3>
      <div class="form-row">
        <div><label>名称</label><input v-model="form.name" /></div>
        <div><label>类型</label><select v-model="form.type"><option value="cat">猫</option><option value="dog">狗</option><option value="other">其他</option></select></div>
      </div>
      <label>状态</label>
      <select v-model="form.status">
        <option value="observed">待救助</option><option value="rescuing">救助中</option>
        <option value="available">待领养</option><option value="adopted">已领养</option><option value="closed">已结案</option>
      </select>
      <label>发现地点</label><input v-model="form.found_location" />
      <label>描述</label><input v-model="form.description" />
      <label>健康情况</label><input v-model="form.health_note" />
      <div class="form-row">
        <div><label>已接种</label><select v-model="form.vaccinated"><option :value="1">是</option><option :value="0">否</option></select></div>
        <div><label>已绝育</label><select v-model="form.neutered"><option :value="1">是</option><option :value="0">否</option></select></div>
      </div>
      <div style="margin-top:16px;display:flex;gap:10px">
        <button class="btn" @click="save">保存</button>
        <button class="btn ghost" @click="show = false">取消</button>
      </div>
    </div>
  </div>
</template>
<script setup>
import { reactive, ref, onMounted } from 'vue'
import { Animals } from '@/api'
import StatusTag from '@/components/StatusTag.vue'
import Pagination from '@/components/Pagination.vue'
import EmptyState from '@/components/EmptyState.vue'
const q = reactive({ page: 1, pageSize: 10 })
const list = ref([]), total = ref(0), show = ref(false)
const form = reactive({ id: null, name: '', type: 'cat', status: 'observed', found_location: '', description: '', health_note: '', vaccinated: 0, neutered: 0 })
async function load() { const d = (await Animals.list({ ...q, status: 'all' })).data; list.value = d.list; total.value = d.total }
function open(a) {
  Object.assign(form, a ? { id: a.id, name: a.name, type: a.type, status: a.status, found_location: a.found_location || '', description: a.description || '', health_note: a.health_note || '', vaccinated: a.vaccinated, neutered: a.neutered }
    : { id: null, name: '', type: 'cat', status: 'observed', found_location: '', description: '', health_note: '', vaccinated: 0, neutered: 0 })
  show.value = true
}
async function save() {
  try { if (form.id) await Animals.update(form.id, form); else await Animals.create(form); show.value = false; load() }
  catch (e) { alert(e.message) }
}
async function del(a) { if (!confirm(`确定删除「${a.name}」？`)) return; try { await Animals.remove(a.id); load() } catch (e) { alert(e.message) } }
onMounted(load)
</script>
