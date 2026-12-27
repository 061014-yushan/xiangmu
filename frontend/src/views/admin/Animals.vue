<template>
  <div>
    <div class="toolbar">
      <h2 style="margin:0">动物档案</h2>
      <div class="spacer"><button class="btn" @click="open()">+ 新增动物</button></div>
    </div>
    <div class="card" style="padding:6px 0">
      <table class="table">
        <thead><tr><th>名称</th><th>类型</th><th>类别 / 领养方式</th><th>状态</th><th>地点</th><th>疫苗/绝育</th><th>操作</th></tr></thead>
        <tbody>
          <tr v-for="a in list" :key="a.id">
            <td>{{ a.name }}</td><td>{{ animalTypeText(a.type) }}</td>
            <td class="small"><span class="chip topic" :class="a.topic || 'stray'">{{ topicLabel(a.topic) }}</span>
              <span class="chip adopt" :class="a.adoption_type || 'stray'">{{ adoptionLabel(a.adoption_type) }}</span></td>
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
        <div><label>类型</label><select v-model="form.type"><option value="cat">猫</option><option value="dog">狗</option><option value="other">其他（含异宠）</option></select></div>
      </div>
      <div v-if="form.type === 'other'">
        <label>具体类型（请选择或填写）</label>
        <input v-model="form.type_other" list="admin-type-list" maxlength="20" placeholder="如：兔子、鹦鹉、乌龟、仓鼠、守宫…" />
        <datalist id="admin-type-list">
          <option v-for="t in OTHER_TYPE_PRESETS" :key="t" :value="t"></option>
        </datalist>
      </div>
      <div class="form-row">
        <div><label>救助专题</label>
          <select v-model="form.topic">
            <option v-for="t in TOPIC_LIST" :key="t.key" :value="t.key">{{ t.ico }} {{ t.label }}</option>
          </select>
        </div>
        <div><label>领养方式</label>
          <select v-model="form.adoption_type">
            <option value="stray">流浪领养</option>
            <option value="transfer">转让领养</option>
          </select>
        </div>
      </div>
      <div v-if="form.adoption_type === 'transfer'">
        <label>转让联系人 / 联系方式</label>
        <input v-model="form.transfer_contact" maxlength="80" placeholder="如：微信 xxx 或手机号（会公开展示）" />
      </div>
      <label>状态</label>
      <select v-model="form.status">
        <option value="observed">待救助</option><option value="rescuing">救助中</option>
        <option value="available">待领养</option><option value="adopted">已领养</option><option value="closed">已结案</option>
      </select>
      <LocationPicker v-model="form.found_location" v-model:latitude="form.latitude" v-model:longitude="form.longitude"
        :title="form.name || '救助地点'" />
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
import LocationPicker from '@/components/LocationPicker.vue'
import { TOPIC_LIST, OTHER_TYPE_PRESETS, topicLabel, adoptionLabel, animalTypeText } from '@/utils/topics'
const q = reactive({ page: 1, pageSize: 10 })
const list = ref([]), total = ref(0), show = ref(false)
const KNOWN_TYPES = ['cat', 'dog', 'other']
const blank = () => ({ id: null, name: '', type: 'cat', type_other: '', topic: 'stray', adoption_type: 'stray', transfer_contact: '',
  status: 'observed', found_location: '', latitude: null, longitude: null, description: '', health_note: '', vaccinated: 0, neutered: 0 })
const form = reactive(blank())
async function load() { const d = (await Animals.list({ ...q, status: 'all' })).data; list.value = d.list; total.value = d.total }
function open(a) {
  Object.assign(form, a ? { id: a.id, name: a.name,
    type: KNOWN_TYPES.includes(a.type) ? a.type : 'other', type_other: KNOWN_TYPES.includes(a.type) ? '' : (a.type || ''),
    topic: a.topic || 'stray', adoption_type: a.adoption_type || 'stray',
    transfer_contact: a.transfer_contact || '', status: a.status, found_location: a.found_location || '',
    latitude: a.latitude ?? null, longitude: a.longitude ?? null, description: a.description || '',
    health_note: a.health_note || '', vaccinated: a.vaccinated, neutered: a.neutered }
    : blank())
  show.value = true
}
async function save() {
  if (form.type === 'other' && !String(form.type_other || '').trim()) { alert('请填写具体的动物类型，如兔子、鹦鹉、乌龟'); return }
  const type = form.type === 'other' ? String(form.type_other).trim().slice(0, 20) : form.type
  const { type_other, ...rest } = form
  const payload = { ...rest, type }
  try { if (form.id) await Animals.update(form.id, payload); else await Animals.create(payload); show.value = false; load() }
  catch (e) { alert(e.message) }
}
async function del(a) { if (!confirm(`确定删除「${a.name}」？`)) return; try { await Animals.remove(a.id); load() } catch (e) { alert(e.message) } }
onMounted(load)
</script>
