<template>
  <img v-for="(src, i) in images" :key="src" :class="[imgClass, { on: i === current }]"
       :src="src" :alt="alt" :style="{ objectPosition: pos }" />
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'

// 专题卡片背景板：单图直接显示；多图每 interval 毫秒切换一张（默认 2 秒），淡入淡出过渡
const props = defineProps({
  images: { type: Array, default: () => [] },
  imgClass: { type: String, default: '' },
  alt: { type: String, default: '' },
  pos: { type: String, default: '52% 34%' },
  interval: { type: Number, default: 2000 }
})

const current = ref(0)
let timer = null

onMounted(() => {
  if (props.images.length > 1) {
    timer = setInterval(() => {
      current.value = (current.value + 1) % props.images.length
    }, props.interval)
  }
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>
