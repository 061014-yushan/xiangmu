<template>
  <!-- 已登录但未实名认证：引导实名（垂直居中），而不是"无权限"；未登录可直接查看填写页 -->
  <div v-if="auth.isLoggedIn && !auth.verified" style="min-height:calc(100vh - 200px);display:grid;place-items:center;padding:24px 16px">
    <div class="card" style="max-width:520px;padding:36px 30px;text-align:center">
      <div style="font-size:44px">🛡️</div>
      <h2 style="margin:10px 0 6px">需要先完成实名认证</h2>
      <p class="muted" style="margin:0 0 20px">救助登记涉及动物的生命安全，为保障信息真实可靠，请先完成实名认证后再进行登记。</p>
      <div style="display:flex;gap:12px;justify-content:center">
        <router-link to="/verify?redirect=%2Frescues%2Fnew" class="btn">去实名</router-link>
        <router-link to="/community" class="btn ghost">暂不认证</router-link>
      </div>
    </div>
  </div>

  <div v-else class="card rescue-card">
    <h2>救助登记</h2>
    <p class="muted small">可为一只新的宠物建档并记录首次救助（街角守望 / 宠爱接力 / 异宠守护），或对已有动物补充一条救助记录。</p>
    <p v-if="!auth.isLoggedIn" class="field-hint guest-notice">🔒 未登录也可以先填写登记信息；点击「提交登记」或上传照片时会提示先登录，登录后自动回到本页并保留已填内容。</p>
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
      <div><label>类型</label><select v-model="f.type"><option value="cat">猫</option><option value="dog">狗</option><option value="other">其他（含异宠）</option></select></div>
    </div>
    <div v-if="!f.animal_id && f.type === 'other'">
      <label>具体类型（请选择或填写）</label>
      <input v-model="f.type_other" list="rescue-type-list" maxlength="20" placeholder="如：兔子、鹦鹉、乌龟、仓鼠、守宫…" />
      <datalist id="rescue-type-list">
        <option v-for="t in OTHER_TYPE_PRESETS" :key="t" :value="t"></option>
      </datalist>
      <p class="field-hint">选择「其他（含异宠）」时，请写明具体是什么动物，方便救助机构按对应流程照料与审核。</p>
    </div>
    <div v-if="!f.animal_id">
      <div class="rescue-topic-row">
        <span class="rescue-topic-label">所属专题</span>
        <span class="chip topic" :class="f.topic">{{ TOPICS[f.topic].ico }} {{ TOPICS[f.topic].label }}</span>
        <span class="muted small">按你进入的专题自动归类，无需选择</span>
      </div>
      <label>领养方式</label>
      <select v-model="f.adoption_type">
        <option value="stray">流浪领养（救助后开放领养，在线提交申请）</option>
        <option value="transfer">转让领养（原主人转让，需留下联系方式）</option>
      </select>
      <div v-if="f.adoption_type === 'transfer'">
        <label>转让联系人 / 联系方式</label>
        <input v-model="f.transfer_contact" maxlength="80" placeholder="如：微信 xxx 或手机号 138xxxxxxxx（会公开展示，便于联系）" />
      </div>
      <LocationPicker v-model="f.found_location" v-model:latitude="f.latitude" v-model:longitude="f.longitude"
        title="救助现场" placeholder="如：幸福小区 3 号楼下（可点右侧「当前位置」或「地图选点」定位，方便大家导航到现场）" />
      <label>救助阶段（由机构复核）</label>
      <select v-model="f.status" :disabled="!canSetStatus">
        <option value="observed">{{ canSetStatus ? '待救助' : '待救助 · 居民登记默认，后续由机构核实调整' }}</option><option value="rescuing">救助中</option><option value="available">待领养</option>
      </select>
    </div>
    <label>现场状况（客观描述）</label>
    <textarea v-model="f.description" placeholder="只写看到的现场情况：毛色、精神状态、有无外伤、所处环境、已做过的处理；不自行判断病因或健康结论，由救助机构核实…"></textarea>
    <label>现场照片（强烈建议上传）</label>
    <input ref="fileRef" type="file" accept="image/*" capture="environment" hidden @change="onPickFile" />
    <div v-if="!f.image" class="upload-drop rescue-drop" @click="fileRef && fileRef.click()">
      <span class="u-ico">📷</span>
      <b>添加现场照片</b>
      <span>点击拍照 / 从相册选择，方便救助机构判断实际状况</span>
    </div>
    <div v-else class="upload-preview rescue-preview">
      <img :src="f.image" alt="现场照片" />
      <div class="u-bar">
        <button type="button" @click="fileRef && fileRef.click()">🔄 更换</button>
        <button type="button" @click="f.image = ''">✕ 移除</button>
      </div>
    </div>
    <div v-if="uploading" class="muted small" style="margin-top:8px">⏳ 照片上传中…</div>
    <div style="margin-top:16px"><button class="btn" :disabled="loading || uploading" @click="submit">{{ loading ? '提交中...' : '提交登记' }}</button></div>
  </div>
</template>
<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { Animals, Rescue, Upload } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { TOPICS, TOPIC_LIST, OTHER_TYPE_PRESETS } from '@/utils/topics'
import LocationPicker from '@/components/LocationPicker.vue'
import { toast } from '@/utils/toast'
const router = useRouter()
const route = useRoute()
const queryTopic = () => (TOPIC_LIST.some((t) => t.key === route.query.topic) ? String(route.query.topic) : 'stray')
const auth = useAuthStore()
const f = reactive({ action: '发现', animal_id: '', name: '', type: 'cat', type_other: '', topic: queryTopic(), adoption_type: 'stray', transfer_contact: '',
  status: 'observed', found_location: '', latitude: null, longitude: null, description: '', image: '' })
const animals = ref([]), loading = ref(false), uploading = ref(false)
const fileRef = ref(null)
const canSetStatus = computed(() => ['volunteer', 'admin'].includes(auth.role) || auth.orgVerified)
const DRAFT_KEY = 'rescue_new_draft'
function saveDraft() {
  try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(f)) } catch { /* 忽略存储不可用 */ }
}
function restoreDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY)
    if (raw) Object.assign(f, JSON.parse(raw))
  } catch { /* 忽略损坏的草稿 */ }
}
function guestLogin() {
  saveDraft()
  toast('请先登录后再进行救助登记')
  router.push({ path: '/login', query: { redirect: '/rescues/new' } })
}
async function onPick() {}
async function onPickFile(e) {
  const file = e.target.files && e.target.files[0]
  if (file) await uploadFile(file)
  e.target.value = ''
}
async function uploadFile(file) {
  if (!auth.isLoggedIn) return guestLogin()
  if (!/^image\//.test(file.type)) { toast('请选择图片文件'); return }
  uploading.value = true
  try { f.image = (await Upload.upload(file)).data.url }
  catch { /* 统一提示 */ }
  uploading.value = false
}
function submit() {
  if (!auth.isLoggedIn) return guestLogin()
  if (!f.animal_id) {
    if (!f.name) return toast('请填写动物名称')
    if (!f.type) return toast('请选择动物类型')
    if (f.type === 'other' && !f.type_other.trim()) return toast('请填写具体的动物类型，如兔子、鹦鹉、乌龟')
  }
  // 「其他」时把用户填写的具体类型直接存入 type（如 兔子 / 鹦鹉），便于展示与筛选
  const type = f.type === 'other' ? f.type_other.trim().slice(0, 20) : f.type
  loading.value = true
  const payload = { action: f.action, description: f.description, image_path: f.image || null }
  if (f.animal_id) {
    payload.animal_id = f.animal_id
    if (f.latitude != null && f.longitude != null) {
      payload.latitude = f.latitude
      payload.longitude = f.longitude
    }
  } else Object.assign(payload, { name: f.name, type, status: f.status, found_location: f.found_location,
    latitude: f.latitude, longitude: f.longitude,
    topic: f.topic, adoption_type: f.adoption_type, transfer_contact: f.adoption_type === 'transfer' ? f.transfer_contact : null })
  Rescue.create(payload).then(() => {
    try { sessionStorage.removeItem(DRAFT_KEY) } catch { /* 忽略 */ }
    toast('登记成功', 'ok')
    // 登记成功后直接进入「我的救助」，让用户立刻看到自己刚登记的帖子/记录
    router.push('/rescues')
  })
    .catch(() => { /* toast 统一提示 */ }).finally(() => loading.value = false)
}
onMounted(async () => {
  restoreDraft()
  // 专题以本次进入的入口为准（在哪个专题登记就归到哪个专题）
  f.topic = queryTopic()
  if (auth.isLoggedIn && !auth.verified) return
  const d = (await Animals.list({ pageSize: 100 })).data
  animals.value = d.list
})
</script>
