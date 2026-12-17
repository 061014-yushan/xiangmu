<template>
  <div ref="wrap" class="act-cover-wrap">
    <div class="act-slides" :class="{ 'no-anim': !animated }" :style="{ transform: `translateX(-${idx * 100}%)` }">
      <div v-for="(s, i) in slides" :key="i" class="act-slide" :class="{ 'fit-contain': fits[s] === 'contain' }"
           :style="fits[s] === 'contain' ? { backgroundImage: `url(${s})` } : null"
           @click="emit('open', covers[idx % covers.length])">
        <img :src="s" alt="" @load="onLoad(s, $event)" />
      </div>
    </div>
    <div v-if="covers.length > 1" class="act-dots">
      <span v-for="(s, i) in covers" :key="i" :class="{ on: i === idx % covers.length }"></span>
    </div>
  </div>
</template>

<script setup>
import { computed, reactive, ref, onMounted, onUnmounted } from 'vue'

const props = defineProps({
  covers: { type: Array, default: () => [] },
  interval: { type: Number, default: 2000 },  // 每张停留 2 秒
  slideMs: { type: Number, default: 520 }     // 左滑动画时长
})
const emit = defineEmits(['open'])

// 末尾追加第一张的克隆：每次都向左滑，滑到克隆帧后无动画回到第 0 帧，实现无缝循环
const slides = computed(() => props.covers.length > 1 ? [...props.covers, props.covers[0]] : props.covers)
const idx = ref(0)
const animated = ref(true)
let timer = null, resetTimer = null

// 自适应显示：图片与容器比例差异明显（过竖或过横）时，改用完整显示（contain）+ 同图模糊底，避免裁掉主体
const wrap = ref(null)
const ratios = reactive({})     // 图片原始宽高比
const boxRatio = ref(1.6)       // 容器宽高比
const fits = computed(() => {
  const out = {}
  for (const [url, r] of Object.entries(ratios)) {
    const d = r / boxRatio.value
    out[url] = (d < 0.82 || d > 1.22) ? 'contain' : 'cover'
  }
  return out
})
function measure() {
  const el = wrap.value
  if (!el) return
  const { width, height } = el.getBoundingClientRect()
  if (width && height) boxRatio.value = width / height
}
function onLoad(url, e) {
  const im = e.target
  if (im.naturalWidth && im.naturalHeight) ratios[url] = im.naturalWidth / im.naturalHeight
}

onMounted(() => {
  measure()
  window.addEventListener('resize', measure)
  if (props.covers.length < 2) return
  timer = setInterval(() => {
    animated.value = true
    idx.value += 1
    if (idx.value === props.covers.length) { // 到达克隆帧
      resetTimer = setTimeout(() => {
        animated.value = false
        idx.value = 0
        requestAnimationFrame(() => requestAnimationFrame(() => { animated.value = true }))
      }, props.slideMs)
    }
  }, props.interval)
})
onUnmounted(() => {
  clearInterval(timer); clearTimeout(resetTimer)
  window.removeEventListener('resize', measure)
})
</script>
