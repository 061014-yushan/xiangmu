<template>
  <div v-if="a">
    <div class="detail-head">
      <div class="cover"><img v-if="a.cover_image && imgOk" :src="a.cover_image" :alt="a.name" @error="imgOk = false" /><span v-else>{{ animalTypeEmoji(a.type, a.topic) }}</span></div>
      <div class="info">
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <h2 style="margin:0">{{ a.name }}</h2>
          <StatusTag :status="a.status" />
          <span class="chip topic" :class="a.topic || 'stray'">{{ TOPICS[a.topic || 'stray'].ico }} {{ topicLabel(a.topic) }}</span>
          <span class="chip adopt" :class="a.adoption_type || 'stray'">{{ adoptionLabel(a.adoption_type) }}</span>
        </div>
        <div class="kv" style="margin-top:12px">
          <span class="k">类型</span><span>{{ animalTypeText(a.type) }}</span>
          <span class="k">救助专题</span><span>{{ TOPICS[a.topic || 'stray'].label }}</span>
          <span class="k">领养方式</span><span>{{ adoptionLabel(a.adoption_type) }}{{ a.adoption_type === 'transfer' ? ' · 原主人转让，直接联系' : ' · 可在线提交领养申请' }}</span>
          <span class="k">发现时间</span><span>{{ a.found_at || '—' }}</span>
          <span class="k">疫苗 / 绝育</span><span>{{ a.vaccinated ? '已接种' : '未接种' }} / {{ a.neutered ? '已绝育' : '未绝育' }}</span>
          <span class="k">健康情况</span><span>{{ a.health_note || '—' }}</span>
        </div>
        <LocationNavigator :latitude="a.latitude" :longitude="a.longitude" :address="a.found_location" :title="a.name" />
      </div>
    </div>

    <div v-if="a.status === 'available'" class="apply-box card">
      <template v-if="a.adoption_type === 'transfer'">
        <h3>转让领养 · 联系转让主人</h3>
        <p class="muted small" style="margin:0 0 10px">这只毛孩由原主人转让领养，可先按下方方式联系了解情况、约时间见面；确认意向后也可以在线登记领养意向，便于平台回访。</p>
        <div class="transfer-box">
          <div class="transfer-main">
            <span class="muted small">联系方式</span>
            <b>{{ a.transfer_contact || '原主人暂未留下联系方式，可在线提交领养意向后由管理员协助对接' }}</b>
          </div>
          <div class="transfer-acts">
            <a v-if="tel" :href="'tel:' + tel" class="btn sm">📞 一键拨打</a>
            <button v-if="a.transfer_contact" type="button" class="btn ghost sm" @click="copyContact">📋 复制联系方式</button>
          </div>
        </div>
      </template>
      <h3 v-else>领养申请 · 在线提交</h3>
      <div v-if="!auth.isLoggedIn" class="apply-login">
        <p class="muted" style="margin:0 0 10px">登录后即可填写养宠情况、提交领养申请，并可在「我的申请」里查看审核进度。</p>
        <router-link :to="{ path: '/login', query: { redirect: route.fullPath } }" class="btn">登录后申请领养</router-link>
      </div>
      <form v-else-if="!submitted" @submit.prevent="apply">
        <label>申请理由（养宠经验、居住情况等）</label>
        <textarea v-model="f.reason" placeholder="请说明你适合的养宠条件"></textarea>
        <label>联系方式 <span style="color:#e5484d">*</span></label>
        <input v-model="f.contact" placeholder="手机号 / 微信号（必填，便于审核与回访联系）" required />
        <div style="margin-top:14px"><button class="btn" :disabled="loading">{{ a.adoption_type === 'transfer' ? '提交领养意向' : '提交申请' }}</button></div>
      </form>
      <div v-else class="alert info">申请已提交，请等待管理员审核。<router-link to="/my/applications">点此查看「我的申请」进度 →</router-link></div>
    </div>
    <div v-else class="alert info apply-closed">
      <template v-if="a.status === 'adopted'">这只毛孩已经找到温暖的家，暂时不再接受领养申请。</template>
      <template v-else>该毛孩目前处于「{{ statusText }}」阶段，暂未开放领养申请；状态更新为「待领养」后，详情页会在这里显示「领养申请」入口。</template>
      <router-link v-if="a.status !== 'adopted'" to="/topics?status=available&adoption_type=stray" style="margin-left:6px">看看其他待领养的毛孩 →</router-link>
    </div>
    <div v-if="a.status === 'available' && a.pendingCount > 0" class="alert warn" style="margin-top:16px">该动物有 {{ a.pendingCount }} 位居民正在申请领养。</div>

    <div class="section"><h3>救助时间线</h3>
      <EmptyState v-if="!a.timeline.length" text="暂无救助记录" />
      <Timeline v-else :items="a.timeline" />
    </div>
  </div>
  <div v-else class="empty">加载中...</div>
</template>
<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { Animals, Applications } from '@/api'
import { useAuthStore } from '@/stores/auth'
import StatusTag from '@/components/StatusTag.vue'
import Timeline from '@/components/Timeline.vue'
import EmptyState from '@/components/EmptyState.vue'
import LocationNavigator from '@/components/LocationNavigator.vue'
import { TOPICS, topicLabel, adoptionLabel, animalTypeText, animalTypeEmoji } from '@/utils/topics'
import { toast } from '@/utils/toast'
const route = useRoute(), auth = useAuthStore()
const a = ref(null), f = reactive({ reason: '', contact: '' })
const imgOk = ref(true)
const loading = ref(false), submitted = ref(false)
const statusText = computed(() => ({ observed: '未救助', rescuing: '救助中', available: '待领养', adopted: '已领养' }[a.value?.status] || a.value?.status || ''))
const tel = computed(() => {
  const m = String(a.value?.transfer_contact || '').match(/1[3-9]\d{9}/)
  return m ? m[0] : ''
})
async function load() { try { a.value = (await Animals.detail(route.params.id)).data } catch (e) { alert(e.message) } }
async function copyContact() {
  const text = a.value?.transfer_contact || ''
  if (!text) return
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text)
    else {
      const ta = document.createElement('textarea')
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta)
    }
    toast('联系方式已复制', 'ok')
  } catch { toast('复制失败，请长按手动复制') }
}
async function apply() {
  if (!f.reason || !String(f.reason).trim()) return alert('请填写申请理由')
  if (!String(f.contact || '').trim()) return alert('请填写联系方式（手机号或微信号）')
  loading.value = true
  try { await Applications.submit(route.params.id, { ...f, contact: String(f.contact).trim() }); submitted.value = true }
  catch (e) { alert(e.message) } finally { loading.value = false }
}
onMounted(load)
</script>
