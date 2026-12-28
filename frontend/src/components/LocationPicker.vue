<template>
  <div class="loc-picker">
    <label>{{ label }}</label>
    <div class="loc-input-row">
      <input :value="modelValue" :placeholder="placeholder" @input="$emit('update:modelValue', $event.target.value)" />
      <button type="button" class="btn ghost sm" :disabled="locating" @click="locateMe">{{ locating ? '定位中…' : '📍 当前位置' }}</button>
      <button type="button" class="btn ghost sm" @click="openPicker">🗺 地图选点</button>
    </div>
    <div v-if="hasCoords(latitude, longitude)" class="loc-meta">
      <span>📌 已定位 {{ Number(latitude).toFixed(5) }}, {{ Number(longitude).toFixed(5) }}</span>
      <span class="loc-links">
        <a :href="markerUri({ lat: latitude, lng: longitude, name: title })" target="_blank" rel="noopener">查看位置 ↗</a>
        <a :href="navUri({ lat: latitude, lng: longitude, name: title, type: 'drive' })" target="_blank" rel="noopener">🧭 导航过去 ↗</a>
        <button type="button" @click="clearCoord">清除坐标</button>
      </span>
    </div>
    <p v-else class="field-hint">点「📍 当前位置」或「🗺 地图选点」标注发现地点，之后大家就能在平台上直接导航到现场。</p>

    <Teleport to="body">
      <div v-if="showModal" class="loc-mask" @click.self="closePicker">
        <div class="loc-dialog">
          <div class="loc-dialog-head">
            <b>🗺 地图选点 · 点击地图标注发现地点</b>
            <button type="button" @click="closePicker">✕</button>
          </div>
          <div class="loc-search-row">
            <input v-model="keyword" placeholder="搜索地点，如：东湖公园南门" @keyup.enter="searchPlace" />
            <button type="button" class="btn sm" :disabled="searching" @click="searchPlace">{{ searching ? '搜索中…' : '搜索' }}</button>
          </div>
          <div v-if="results.length" class="loc-results">
            <button v-for="r in results" :key="r.id" type="button" @click="pickResult(r)">
              <b>{{ r.title }}</b><span class="muted small">{{ r.address }}</span>
            </button>
          </div>
          <div ref="mapEl" class="loc-map"></div>
          <div class="loc-dialog-foot">
            <span class="muted small">{{ picked ? `已选：${picked.lat.toFixed(5)}, ${picked.lng.toFixed(5)}` : '请在地图上点击选择位置' }}</span>
            <div class="loc-foot-actions">
              <a v-if="picked" :href="navUri({ lat: picked.lat, lng: picked.lng, name: title, type: 'drive' })" target="_blank" rel="noopener">腾讯地图导航 ↗</a>
              <button type="button" class="btn ghost sm" @click="closePicker">取消</button>
              <button type="button" class="btn sm" :disabled="!picked" @click="confirmPick">确认此位置</button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
<script setup>
import { ref, nextTick, onBeforeUnmount } from 'vue'
import { loadTMap, wgs84ToGcj02, navUri, markerUri, hasCoords } from '@/utils/tmap'
import { toast } from '@/utils/toast'
const props = defineProps({
  modelValue: { type: String, default: '' },
  latitude: { type: [Number, String], default: null },
  longitude: { type: [Number, String], default: null },
  label: { type: String, default: '发现地点' },
  title: { type: String, default: '救助地点' },
  placeholder: { type: String, default: '如：幸福小区 3 号楼下（可点右侧地图定位）' }
})
const emit = defineEmits(['update:modelValue', 'update:latitude', 'update:longitude'])
const showModal = ref(false), locating = ref(false), searching = ref(false)
const keyword = ref(''), results = ref([]), picked = ref(null), pickedAddress = ref('')
const mapEl = ref(null)
let TMapApi = null, map = null, markerLayer = null

const PIN_SVG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="36" viewBox="0 0 28 36">' +
  '<path d="M14 0C6.3 0 0 6.3 0 14c0 10 14 22 14 22s14-12 14-22C28 6.3 21.7 0 14 0z" fill="#e0663c"/>' +
  '<circle cx="14" cy="14" r="5" fill="#fff"/></svg>'
)

function clearCoord() {
  emit('update:latitude', null)
  emit('update:longitude', null)
}
function closePicker() {
  showModal.value = false
  results.value = []
  if (map) { try { map.destroy() } catch {} map = null; markerLayer = null }
}
onBeforeUnmount(closePicker)

async function openPicker(silent = false) {
  TMapApi = await loadTMap()
  if (!TMapApi) {
    // 无内嵌地图权限时，直接调起合规的腾讯地图查看/导航，用户可复制地址回填
    if (hasCoords(props.latitude, props.longitude)) {
      window.open(markerUri({ lat: props.latitude, lng: props.longitude, name: props.title }), '_blank', 'noopener')
      if (!silent) toast('已打开腾讯地图定位页面，确认地点后可把地址填到输入框')
    } else {
      window.open('https://map.qq.com/', '_blank', 'noopener')
      if (!silent) toast('已打开腾讯地图，选好地点后把地址填到输入框；也可用「📍 当前位置」直接定位')
    }
    return
  }
  showModal.value = true
  await nextTick()
  initMap()
}
function initMap() {
  if (map) { try { map.destroy() } catch {} }
  const has = hasCoords(props.latitude, props.longitude)
  const center = has
    ? new TMapApi.LatLng(Number(props.latitude), Number(props.longitude))
    : new TMapApi.LatLng(30.5842, 114.3056)
  map = new TMapApi.Map(mapEl.value, { zoom: has ? 15 : 12, center })
  markerLayer = new TMapApi.MultiMarker({
    map,
    styles: { pin: new TMapApi.MarkerStyle({ width: 28, height: 36, anchor: { x: 14, y: 36 }, src: PIN_SVG }) },
    geometries: has ? [{ id: 'p', styleId: 'pin', position: center }] : []
  })
  if (has) picked.value = { lat: Number(props.latitude), lng: Number(props.longitude) }
  map.on('click', (evt) => setPin(evt.latLng))
}
function setPin(latLng) {
  const lat = Math.round(latLng.lat * 1e6) / 1e6
  const lng = Math.round(latLng.lng * 1e6) / 1e6
  picked.value = { lat, lng }
  markerLayer.setGeometries([{ id: 'p', styleId: 'pin', position: new TMapApi.LatLng(lat, lng) }])
  reverseGeocode(latLng)
}
async function reverseGeocode(latLng) {
  try {
    const res = await new TMapApi.service.Geocoder().getAddress({ location: latLng })
    if (res.status === 0 && res.result) {
      pickedAddress.value = res.result.formatted_addresses?.recommend || res.result.address || ''
    }
  } catch { /* 逆解析失败时保留手动填写的地址 */ }
}
async function searchPlace() {
  const kw = keyword.value.trim()
  if (!kw || !map) return
  searching.value = true
  try {
    const res = await new TMapApi.service.Search({ pageSize: 8 })
      .searchNearby({ keyword: kw, center: map.getCenter(), radius: 1000, autoExtend: true, orderby: '_distance' })
    results.value = res.status === 0 && Array.isArray(res.result?.data) ? res.result.data : []
    if (!results.value.length) toast('没有找到匹配的地点，可直接点击地图标注')
  } catch { toast('地点搜索失败，请直接点击地图标注') }
  finally { searching.value = false }
}
function pickResult(r) {
  if (!r.location) return
  const ll = new TMapApi.LatLng(r.location.lat, r.location.lng)
  map.setCenter(ll)
  map.setZoom(16)
  pickedAddress.value = [r.title, r.address].filter(Boolean).join(' · ')
  setPin(ll)
  results.value = []
}
function confirmPick() {
  if (!picked.value) return
  emit('update:latitude', picked.value.lat)
  emit('update:longitude', picked.value.lng)
  if (pickedAddress.value) emit('update:modelValue', pickedAddress.value)
  closePicker()
  toast('已定位发现地点，可提交登记', 'ok')
}
function locateFail(msg) {
  locating.value = false
  toast(msg)
  openPicker(true)
}
async function locateMe() {
  if (!navigator.geolocation) return locateFail('当前浏览器不支持定位，已为你打开地图选点')
  // 非 https / localhost 环境下浏览器会直接禁止定位
  if (!window.isSecureContext) return locateFail('当前网址不是安全连接，浏览器禁止定位，已打开地图选点')
  // 已被拒绝时无需等待超时，直接给出授权路径并降级到地图选点
  try {
    const perm = await navigator.permissions?.query({ name: 'geolocation' })
    if (perm?.state === 'denied') {
      return locateFail('定位权限被拒绝：请点地址栏左侧图标 → 位置信息 → 允许，或直接在地图上点选')
    }
  } catch { /* 部分浏览器不支持 Permissions API，继续尝试定位 */ }
  locating.value = true
  navigator.geolocation.getCurrentPosition(async (pos) => {
    locating.value = false
    const [lat, lng] = wgs84ToGcj02(pos.coords.latitude, pos.coords.longitude)
    emit('update:latitude', lat)
    emit('update:longitude', lng)
    const api = TMapApi || await loadTMap()
    if (api) {
      TMapApi = api
      try {
        const res = await new api.service.Geocoder().getAddress({ location: new api.LatLng(lat, lng) })
        if (res.status === 0 && res.result) {
          emit('update:modelValue', res.result.formatted_addresses?.recommend || res.result.address || '')
          return toast('已获取当前位置并回填地址', 'ok')
        }
      } catch { /* 逆解析失败则提示手动补地址 */ }
    }
    toast('已获取当前位置坐标，请补充详细地址', 'ok')
  }, (err) => {
    const msg = err?.code === 1
      ? '定位权限被拒绝：请点地址栏左侧图标 → 位置信息 → 允许，或直接在地图上点选'
      : err?.code === 2
        ? '系统定位服务不可用，已打开地图选点'
        : err?.code === 3
          ? '定位超时，已打开地图选点'
          : '定位失败，已打开地图选点'
    locateFail(msg)
  }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 })
}
</script>
