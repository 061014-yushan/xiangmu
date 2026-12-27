<template>
  <div class="loc-nav-card">
    <div class="loc-nav-head">
      <div>
        <b>📍 发现地点</b>
        <span>{{ address || '暂未填写具体地址' }}</span>
      </div>
      <button type="button" class="btn sm" :disabled="!hasCoords(latitude, longitude) && !address" @click="open">🧭 导航前往</button>
    </div>
    <p v-if="!hasCoords(latitude, longitude)" class="muted small" style="margin:6px 0 0">该档案暂未标注地图坐标，仍可按地址在腾讯地图中搜索导航。</p>

    <Teleport to="body">
      <div v-if="show" class="loc-mask" @click.self="close">
        <div class="loc-dialog nav-dialog">
          <div class="loc-dialog-head">
            <b>🧭 导航到「{{ title }}」</b>
            <button type="button" @click="close">✕</button>
          </div>
          <div class="nav-dest">目的地：{{ address || '救助现场' }}</div>

          <template v-if="embedded">
            <div class="nav-modes">
              <button v-for="m in modes" :key="m.key" type="button" :class="{ active: mode === m.key }" @click="setMode(m.key)">{{ m.label }}</button>
              <button type="button" @click="locateOrigin">📍 重新定位我的位置</button>
            </div>
            <div ref="mapEl" class="loc-map"></div>
            <div class="nav-route-info">{{ routeInfo || '正在规划路线…' }}</div>
          </template>
          <div v-else class="nav-fallback">
            <p class="muted small" style="margin:0 0 12px">选择出行方式，直接唤起腾讯地图导航（免 Key，手机端可跳转地图 App）：</p>
            <div class="nav-fallback-btns">
              <a :href="navUri({ lat: latitude, lng: longitude, name: destName, type: 'drive' })" class="btn sm" target="_blank" rel="noopener">🚗 驾车导航</a>
              <a :href="navUri({ lat: latitude, lng: longitude, name: destName, type: 'bus' })" class="btn ghost sm" target="_blank" rel="noopener">🚌 公交导航</a>
              <a :href="navUri({ lat: latitude, lng: longitude, name: destName, type: 'walk' })" class="btn ghost sm" target="_blank" rel="noopener">🚶 步行导航</a>
              <a v-if="hasCoords(latitude, longitude)" :href="markerUri({ lat: latitude, lng: longitude, name: destName })" class="btn ghost sm" target="_blank" rel="noopener">📍 查看位置</a>
            </div>
            <p class="field-hint" style="margin-top:14px">如需在平台页面内直接显示路线地图，可在项目环境变量 VITE_TMAP_KEY 中配置自行申请的腾讯地图 Key。</p>
          </div>

          <div class="loc-dialog-foot">
            <span class="muted small">{{ hasCoords(latitude, longitude) ? `目的地坐标 ${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)}` : '仅按地址导航' }}</span>
            <a :href="navUri({ lat: latitude, lng: longitude, name: destName, type: 'drive' })" target="_blank" rel="noopener" class="btn ghost sm">腾讯地图打开 ↗</a>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
<script setup>
import { ref, nextTick, onBeforeUnmount } from 'vue'
import { loadTMap, wgs84ToGcj02, navUri, markerUri, hasCoords } from '@/utils/tmap'
const props = defineProps({
  latitude: { type: [Number, String], default: null },
  longitude: { type: [Number, String], default: null },
  address: { type: String, default: '' },
  title: { type: String, default: '救助地点' }
})
const show = ref(false), embedded = ref(false), mode = ref('drive'), routeInfo = ref('')
const mapEl = ref(null)
const modes = [
  { key: 'drive', label: '🚗 驾车' },
  { key: 'walk', label: '🚶 步行' },
  { key: 'bike', label: '🚲 骑行' },
  { key: 'bus', label: '🚌 公交' }
]
const destName = props.address || props.title
let TMapApi = null, map = null, lineLayer = null, destMarker = null, origin = null, routeLayer = null

function close() {
  show.value = false
  if (map) { try { map.destroy() } catch {} }
  map = null; lineLayer = null; destMarker = null; origin = null; routeLayer = null
}
onBeforeUnmount(close)

async function open() {
  show.value = true
  routeInfo.value = ''
  TMapApi = await loadTMap()
  embedded.value = !!TMapApi && hasCoords(props.latitude, props.longitude)
  if (!embedded.value) return
  await nextTick()
  initMap()
  locateOrigin()
}
function initMap() {
  if (map) { try { map.destroy() } catch {} }
  const dest = new TMapApi.LatLng(Number(props.latitude), Number(props.longitude))
  map = new TMapApi.Map(mapEl.value, { zoom: 13, center: dest })
  destMarker = new TMapApi.MultiMarker({
    map,
    styles: { dest: new TMapApi.MarkerStyle({ width: 28, height: 36, anchor: { x: 14, y: 36 },
      src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="28" height="36" viewBox="0 0 28 36"><path d="M14 0C6.3 0 0 6.3 0 14c0 10 14 22 14 22s14-12 14-22C28 6.3 21.7 0 14 0z" fill="#e0663c"/><circle cx="14" cy="14" r="5" fill="#fff"/></svg>') }) },
    geometries: [{ id: 'dest', styleId: 'dest', position: dest }]
  })
}
function locateOrigin() {
  if (!embedded.value) return
  routeInfo.value = '正在获取你的当前位置…'
  if (!navigator.geolocation) return fallbackOrigin()
  navigator.geolocation.getCurrentPosition((pos) => {
    const [lat, lng] = wgs84ToGcj02(pos.coords.latitude, pos.coords.longitude)
    origin = new TMapApi.LatLng(lat, lng)
    drawRoute()
  }, () => fallbackOrigin(), { enableHighAccuracy: true, timeout: 8000 })
}
function fallbackOrigin() {
  // 拒绝定位时，以目的地附近约 1.2km 处作为示意起点，仍可预览路线规划效果
  const d = new TMapApi.LatLng(Number(props.latitude), Number(props.longitude))
  origin = new TMapApi.LatLng(d.lat + 0.011, d.lng - 0.011)
  routeInfo.value = '未能获取当前位置，已显示目的地周边示意路线；可点「重新定位我的位置」重试。'
  drawRoute(true)
}
function setMode(m) { mode.value = m; drawRoute() }
async function drawRoute(keepTip = false) {
  if (!map || !origin) return
  if (!keepTip) routeInfo.value = '正在规划路线…'
  try {
    const to = new TMapApi.LatLng(Number(props.latitude), Number(props.longitude))
    let service
    if (mode.value === 'walk') service = new TMapApi.service.Walking()
    else if (mode.value === 'bike') service = new TMapApi.service.Bicycling()
    else if (mode.value === 'bus') service = new TMapApi.service.Transit({ policy: 'LEAST_TRANSFER' })
    else service = new TMapApi.service.Driving({ policy: 'LEAST_TIME' })
    const plan = await service.search({ from: origin, to })
    const route = plan.result?.routes?.[0]
    if (!route || !route.polyline?.length) throw new Error('NO_ROUTE')
    if (routeLayer) routeLayer.setMap(null)
    routeLayer = new TMapApi.MultiPolyline({
      map,
      styles: { line: new TMapApi.PolylineStyle({ color: '#e0663c', width: 6, borderWidth: 1, borderColor: '#ffffff', lineCap: 'round' }) },
      geometries: [{ id: 'r', styleId: 'line', paths: route.polyline }]
    })
    if (originMarker) originMarker.setMap(null)
    originMarker = new TMapApi.MultiMarker({
      map,
      styles: { from: new TMapApi.MarkerStyle({ width: 22, height: 22, anchor: { x: 11, y: 11 },
        src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22"><circle cx="11" cy="11" r="9" fill="#2b8a6e" stroke="#fff" stroke-width="3"/></svg>') }) },
      geometries: [{ id: 'from', styleId: 'from', position: origin }]
    })
    const km = route.distance >= 1000 ? (route.distance / 1000).toFixed(1) + ' 公里' : Math.round(route.distance) + ' 米'
    const min = Math.max(1, Math.round(route.duration || 0)) + ' 分钟'
    routeInfo.value = (keepTip ? routeInfo.value + ' ' : '') + `路线：约 ${km} · 预计 ${min}`
    const b = route.polyline.reduce((acc, p) => ({
      minLat: Math.min(acc.minLat, p.lat), maxLat: Math.max(acc.maxLat, p.lat),
      minLng: Math.min(acc.minLng, p.lng), maxLng: Math.max(acc.maxLng, p.lng)
    }), { minLat: 90, maxLat: -90, minLng: 180, maxLng: -180 })
    if (TMapApi.LatLngBounds && map.fitBounds) {
      map.fitBounds(new TMapApi.LatLngBounds(
        new TMapApi.LatLng(b.minLat, b.minLng),
        new TMapApi.LatLng(b.maxLat, b.maxLng)
      ))
    }
  } catch {
    routeInfo.value = '路线规划暂不可用，可点下方「腾讯地图打开」直接导航。'
  }
}
let originMarker = null
</script>
