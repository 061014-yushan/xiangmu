import { ref } from 'vue'

// 跨页面跳转时的过渡遮罩状态
export const pageLoading = ref(false)

let timer = null
let shownAt = 0

export function startPageLoading() {
  if (timer) { clearTimeout(timer); timer = null }
  if (!pageLoading.value) {
    pageLoading.value = true
    shownAt = Date.now()
  }
}

// minMs：至少停留多久，避免本地已缓存页面时一闪而过看不见
export function stopPageLoading(minMs = 360) {
  const wait = Math.max(0, minMs - (Date.now() - shownAt))
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => { pageLoading.value = false; timer = null }, wait)
}
