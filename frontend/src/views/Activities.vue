<template>
  <div>
    <div class="upd-hero">
      <div class="upd-hero-ico">💛</div>
      <div>
        <h2>爱心活动</h2>
        <p>志愿招募、暖窝计划、线下领养日、公益课堂——每一条都点进去看看详情，找个能搭把手的位置</p>
      </div>
    </div>

    <div class="toolbar">
      <div class="ctabs" style="padding:0;flex:1">
        <button v-for="c in cats" :key="c" class="ctab" :class="{ active: cat === c }" @click="pickCat(c)">{{ c }}</button>
      </div>
      <select v-model="status" style="max-width:150px" @change="load">
        <option value="">全部状态</option>
        <option value="ongoing">进行中</option>
        <option value="ended">已结束</option>
      </select>
    </div>

    <div v-if="loading" class="empty">加载中...</div>
    <EmptyState v-else-if="!list.length" text="这个分类下还没有活动" />
    <div v-else class="act-grid">
      <ActivityCard v-for="a in list" :key="a.id" :item="a" />
    </div>
    <Pagination v-if="total > pageSize" :page="page" :page-size="pageSize" :total="total" @update:page="onPage" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { Activities } from '@/api'
import ActivityCard from '@/components/ActivityCard.vue'
import Pagination from '@/components/Pagination.vue'
import EmptyState from '@/components/EmptyState.vue'

const cats = ['全部', '志愿招募', '爱心募捐', '线下领养日', '公益课堂', '活动回顾']
const cat = ref('全部')
const status = ref('')
const list = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = 9
const loading = ref(true)

const params = computed(() => ({
  page: page.value, pageSize,
  status: status.value || undefined,
  category: cat.value === '全部' ? undefined : cat.value
}))

async function load() {
  loading.value = true
  try {
    const d = (await Activities.list(params.value)).data
    list.value = d.list; total.value = d.total
  } catch { list.value = [] }
  loading.value = false
}
function pickCat(c) { cat.value = c; page.value = 1; load() }
function onPage(p) { page.value = p; window.scrollTo({ top: 0, behavior: 'smooth' }); load() }
onMounted(load)
</script>
