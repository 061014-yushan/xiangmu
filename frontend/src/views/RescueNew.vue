<template>
  <!-- 未实名认证：引导实名（垂直居中），而不是"无权限" -->
  <div v-if="!auth.verified" style="min-height:calc(100vh - 200px);display:grid;place-items:center;padding:24px 16px">
    <div class="card" style="max-width:520px;padding:36px 30px;text-align:center">
      <div style="font-size:44px">🛡️</div>
      <h2 style="margin:10px 0 6px">需要先完成实名认证</h2>
      <p class="muted" style="margin:0 0 20px">救助登记涉及流浪动物的生命安全，为保障信息真实可靠，请先完成实名认证后再进行登记。</p>
      <div style="display:flex;gap:12px;justify-content:center">
        <router-link to="/verify?redirect=%2Frescues%2Fnew" class="btn">去实名</router-link>
        <router-link to="/community" class="btn ghost">暂不认证</router-link>
      </div>
    </div>
  </div>

  <div v-else class="card" style="max-width:640px;padding:22px">
    <h2>救助登记</h2>
    <p class="muted small">可为一只新的流浪动物建档并记录首次救助，或对已有动物补充一条救助记录。</p>
    <label>救助动作</label>
    <select v-model="f.action">
      <option>发现</option><option>接回</option><option>送医</option><option>疫苗</option><option>绝育</option><option>治疗</option>
    </select>
    <label>关联动物（选填，留空则新建）</label>
    <select v-model="f.animal_id" @change="onPick">
      <option value="">— 新建动物 —</option>
      <option v-for="a in animals" :key="a.id" :value="a.id">{{ a.name }}（{{ a.found_location || '未登记地点' }}）</option>
    </select>
    <div v-if="!f.animal_id" class="form-row">
      <div><label>名称</label><input v-model="f.name" placeholder="如：橘猫-002" /></div>
      <div><label>类型</label><select v-model="f.type"><option value="cat">猫</option><option value="dog">狗</option><option value="other">其他</option></select></div>
    </div>
    <div v-if="!f.animal_id">
      <label>发现地点</label><input v-model="f.found_location" placeholder="如：幸福小区 3 号楼下" />
      <label>初始状态</label>
      <select v-model="f.status"><option value="observed">待救助</option><option value="rescuing">救助中</option><option value="available">待领养</option></select>
    </div>
    <label>说明</label><textarea v-model="f.description" placeholder="记录救助过程、身体状况等"></textarea>
    <div style="margin-top:16px"><button class="btn" :disabled="loading" @click="submit">{{ loading ? '提交中...' : '提交登记' }}</button></div>
  </div>
</template>
<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Animals, Rescue } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { toast } from '@/utils/toast'
const router = useRouter()
const auth = useAuthStore()
const f = reactive({ action: '发现', animal_id: '', name: '', type: 'cat', status: 'observed', found_location: '', description: '' })
const animals = ref([]), loading = ref(false)
async function onPick() {}
function submit() {
  if (!f.animal_id && (!f.name || !f.type)) return toast('请填写动物名称和类型')
  loading.value = true
  const payload = { action: f.action, description: f.description }
  if (f.animal_id) payload.animal_id = f.animal_id
  else Object.assign(payload, { name: f.name, type: f.type, status: f.status, found_location: f.found_location })
  Rescue.create(payload).then(() => {
    toast('登记成功', 'ok')
    // 居民角色的工作台是首页；志愿者/管理员进入"我的救助"
    router.push(['volunteer', 'admin'].includes(auth.role) ? '/rescues' : '/')
  })
    .catch(() => { /* toast 统一提示 */ }).finally(() => loading.value = false)
}
onMounted(async () => {
  if (!auth.verified) return
  const d = (await Animals.list({ pageSize: 100 })).data
  animals.value = d.list
})
</script>
