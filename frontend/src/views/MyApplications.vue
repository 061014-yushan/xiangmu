<template>
  <div>
    <h2>我的领养申请</h2>
    <div v-if="!auth.isLoggedIn" class="card guest-panel">
      <div class="guest-ico">📋</div>
      <h3>登录后查看你的领养申请</h3>
      <p class="muted">未登录也可以浏览页面和动物档案；登录后可查看申请进度、取消待审核申请。</p>
      <div class="guest-actions">
        <router-link to="/login?redirect=%2Fmy%2Fapplications" class="btn">去登录</router-link>
        <router-link to="/register?redirect=%2Fmy%2Fapplications" class="btn ghost">注册账号</router-link>
      </div>
    </div>
    <template v-else>
    <div class="card" style="padding:6px 0">
      <table class="table">
        <thead><tr><th>动物</th><th>类型</th><th>申请时间</th><th>状态</th><th>备注</th><th></th></tr></thead>
        <tbody>
          <tr v-for="it in list" :key="it.id">
            <td><router-link :to="`/animals/${it.animal_id}`">{{ it.animal_name }}</router-link></td>
            <td>{{ it.type === 'dog' ? '狗' : '猫' }}</td>
            <td class="muted small">{{ it.created_at }}</td>
            <td><StatusTag :status="it.status" /></td>
            <td class="muted small">{{ it.reject_reason || '—' }}</td>
            <td><button v-if="it.status === 'pending'" class="btn ghost sm" @click="cancel(it.id)">取消</button></td>
          </tr>
        </tbody>
      </table>
      <EmptyState v-if="!list.length" text="还没有提交过申请" />
    </div>
    <Pagination v-if="total > q.pageSize" v-model:page="q.page" :page-size="q.pageSize" :total="total" @update:page="load" />
    </template>
  </div>
</template>
<script setup>
import { reactive, ref, onMounted } from 'vue'
import { Applications } from '@/api'
import { useAuthStore } from '@/stores/auth'
import StatusTag from '@/components/StatusTag.vue'
import Pagination from '@/components/Pagination.vue'
import EmptyState from '@/components/EmptyState.vue'
const auth = useAuthStore()
const q = reactive({ page: 1, pageSize: 10 })
const list = ref([]), total = ref(0)
async function load() { if (!auth.isLoggedIn) return; const d = (await Applications.mine({ ...q })).data; list.value = d.list; total.value = d.total }
async function cancel(id) { if (!confirm('确定取消该申请？')) return; try { await Applications.cancel(id); load() } catch (e) { alert(e.message) } }
onMounted(load)
</script>
