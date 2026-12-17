<template>
  <div v-if="has" class="hc">
    <div class="hc-head">
      <span>🩺 救助中心体检记录</span>
      <span v-if="petName" class="hc-pet">🐾 {{ petName }}</span>
    </div>
    <div class="hc-grid">
      <div v-if="h.vaccinated"><span>💉 疫苗</span><b :class="tone(h.vaccinated)">{{ h.vaccinated }}</b></div>
      <div v-if="h.cold"><span>🤧 感冒 / 呼吸道</span><b :class="tone(h.cold)">{{ h.cold }}</b></div>
      <div v-if="h.overall"><span>❤️ 整体健康</span><b :class="tone(h.overall)">{{ h.overall }}</b></div>
      <div v-if="rescueStatus"><span>📌 救助进展</span><b class="hc-blue">{{ rescueStatus }}</b></div>
    </div>
    <p v-if="conditionNote" class="hc-line"><span>病况</span>{{ conditionNote }}</p>
    <p v-if="h.issues && h.issues !== '无'" class="hc-line"><span>异常项</span>{{ h.issues }}</p>
  </div>
</template>

<script setup>
import { computed } from 'vue'
const props = defineProps({
  healthInfo: { type: [String, Object], default: null },
  conditionNote: { type: String, default: '' },
  rescueStatus: { type: String, default: '' },
  petName: { type: String, default: '' }
})
const h = computed(() => {
  let v = props.healthInfo
  if (typeof v === 'string') { try { v = JSON.parse(v) } catch { v = null } }
  return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}
})
const has = computed(() => !!(props.petName || props.conditionNote || props.rescueStatus ||
  h.value.vaccinated || h.value.cold || h.value.overall || h.value.issues))
function tone(v) {
  const s = String(v || '')
  if (/健康$|已接种|^无$|正常|好转/.test(s)) return 'hc-ok'
  if (/需治疗|未接种|感染|严重/.test(s)) return 'hc-bad'
  return 'hc-warn'
}
</script>
