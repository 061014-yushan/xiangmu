<template>
  <div>
    <h2>统计看板</h2>
    <div class="stat-grid" v-if="ov">
      <div class="card stat"><div class="num">{{ ov.totalAnimals }}</div><div class="lbl">动物总数</div></div>
      <div class="card stat"><div class="num">{{ ov.byStatus.available || 0 }}</div><div class="lbl">待领养</div></div>
      <div class="card stat"><div class="num">{{ ov.byStatus.observed || 0 }}</div><div class="lbl">待救助</div></div>
      <div class="card stat"><div class="num">{{ ov.byStatus.adopted || 0 }}</div><div class="lbl">已领养</div></div>
      <div class="card stat"><div class="num">{{ ov.adoptionRate }}%</div><div class="lbl">领养率</div></div>
      <div class="card stat"><div class="num">{{ ov.dueFollowups }}</div><div class="lbl">待回访</div></div>
    </div>

    <div class="card" style="padding:18px;margin-top:16px">
      <h3>近 30 天救助 / 领养趋势</h3>
      <div v-for="t in trend" :key="t.date" class="trend-row">
        <span class="lab">{{ t.date.slice(5) }}</span>
        <div style="flex:1">
          <div class="bar"><i :style="{ width: Math.max(t.rescues * 8, t.rescues ? 4 : 0) + '%' }" /></div>
        </div>
        <span class="small muted">救{{ t.rescues }} / 领{{ t.adoptions }}</span>
      </div>
      <p v-if="trend.every(t => !t.rescues && !t.adoptions)" class="muted small">近期暂无数据。</p>
    </div>
  </div>
</template>
<script setup>
import { ref, onMounted } from 'vue'
import { Stats } from '@/api'
const ov = ref(null), trend = ref([])
onMounted(async () => {
  ov.value = (await Stats.overview()).data
  const t = (await Stats.trend(30)).data
  trend.value = t.slice(-14)
})
</script>
