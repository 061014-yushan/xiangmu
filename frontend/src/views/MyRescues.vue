<template>
  <div>
    <div class="toolbar">
      <h2 style="margin:0">我的救助记录</h2>
      <div class="spacer"><router-link to="/rescues/new" class="btn">+ 登记救助</router-link></div>
    </div>
    <div class="card" style="padding:6px 0">
      <table class="table">
        <thead><tr><th>现场照片</th><th>动物</th><th>动作</th><th>说明</th><th>时间</th></tr></thead>
        <tbody>
          <tr v-for="r in list" :key="r.id">
            <td>
              <img v-if="r.image_path" :src="r.image_path" class="rescue-thumb" alt="现场照片" @click="viewer = r.image_path" />
              <span v-else class="muted small">—</span>
            </td>
            <td><router-link :to="`/animals/${r.aid}`">{{ r.animal_name }}</router-link></td>
            <td>{{ r.action }}</td>
            <td class="muted small">{{ r.description || '—' }}</td>
            <td class="muted small">{{ r.created_at }}</td>
          </tr>
        </tbody>
      </table>
      <EmptyState v-if="!list.length" text="还没有救助记录" />
    </div>
    <Pagination v-if="total > q.pageSize" v-model:page="q.page" :page-size="q.pageSize" :total="total" @update:page="load" />
    <div v-if="viewer" class="img-viewer" @click="viewer = ''"><img :src="viewer" /></div>
  </div>
</template>
<script setup>
import { reactive, ref, onMounted } from 'vue'
import { Rescue } from '@/api'
import Pagination from '@/components/Pagination.vue'
import EmptyState from '@/components/EmptyState.vue'
const q = reactive({ mine: 1, page: 1, pageSize: 12 })
const list = ref([]), total = ref(0), viewer = ref('')
async function load() { const d = (await Rescue.list({ ...q })).data; list.value = d.list; total.value = d.total }
onMounted(load)
</script>
