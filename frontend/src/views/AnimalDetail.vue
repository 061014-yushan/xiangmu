<template>
  <div v-if="a">
    <div class="detail-head">
      <div class="cover"><img v-if="a.cover_image && imgOk" :src="a.cover_image" :alt="a.name" @error="imgOk = false" /><span v-else>{{ a.type === 'dog' ? '🐶' : '🐱' }}</span></div>
      <div class="info">
        <div style="display:flex;gap:10px;align-items:center"><h2 style="margin:0">{{ a.name }}</h2><StatusTag :status="a.status" /></div>
        <div class="kv" style="margin-top:12px">
          <span class="k">类型</span><span>{{ a.type === 'dog' ? '狗' : '猫' }}</span>
          <span class="k">发现地点</span><span>{{ a.found_location || '—' }}</span>
          <span class="k">发现时间</span><span>{{ a.found_at || '—' }}</span>
          <span class="k">疫苗 / 绝育</span><span>{{ a.vaccinated ? '已接种' : '未接种' }} / {{ a.neutered ? '已绝育' : '未绝育' }}</span>
          <span class="k">健康情况</span><span>{{ a.health_note || '—' }}</span>
        </div>
      </div>
    </div>

    <div v-if="a.status === 'available'" class="apply-box card">
      <h3>我想领养</h3>
      <p v-if="!auth.isLoggedIn" class="muted">请先 <router-link to="/login">登录</router-link> 后再提交领养申请。</p>
      <form v-else-if="!submitted" @submit.prevent="apply">
        <label>申请理由（养宠经验、居住情况等）</label>
        <textarea v-model="f.reason" placeholder="请说明你适合的养宠条件"></textarea>
        <label>联系方式（选填）</label>
        <input v-model="f.contact" placeholder="手机号" />
        <div style="margin-top:14px"><button class="btn" :disabled="loading">提交申请</button></div>
      </form>
      <div v-else class="alert info">申请已提交，请等待管理员审核。可在「我的申请」查看进度。</div>
    </div>
    <div v-else-if="a.pendingCount > 0" class="alert warn" style="margin-top:16px">该动物有 {{ a.pendingCount }} 位居民正在申请领养。</div>

    <div class="section"><h3>救助时间线</h3>
      <EmptyState v-if="!a.timeline.length" text="暂无救助记录" />
      <Timeline v-else :items="a.timeline" />
    </div>
  </div>
  <div v-else class="empty">加载中...</div>
</template>
<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { Animals, Applications } from '@/api'
import { useAuthStore } from '@/stores/auth'
import StatusTag from '@/components/StatusTag.vue'
import Timeline from '@/components/Timeline.vue'
import EmptyState from '@/components/EmptyState.vue'
const route = useRoute(), auth = useAuthStore()
const a = ref(null), f = reactive({ reason: '', contact: '' })
const imgOk = ref(true)
const loading = ref(false), submitted = ref(false)
async function load() { try { a.value = (await Animals.detail(route.params.id)).data } catch (e) { alert(e.message) } }
async function apply() {
  if (!f.reason) return alert('请填写申请理由')
  loading.value = true
  try { await Applications.submit(route.params.id, f); submitted.value = true }
  catch (e) { alert(e.message) } finally { loading.value = false }
}
onMounted(load)
</script>
