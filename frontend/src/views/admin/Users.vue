<template>
  <div>
    <h2>用户管理</h2>
    <div class="card" style="padding:6px 0">
      <table class="table">
        <thead><tr><th>用户名</th><th>姓名</th><th>角色</th><th>手机号</th><th>状态</th><th>操作</th></tr></thead>
        <tbody>
          <tr v-for="u in list" :key="u.id">
            <td>{{ u.username }}</td>
            <td>{{ u.name }}</td>
            <td>
              <select :value="u.role" style="max-width:110px" @change="setRole(u, $event.target.value)">
                <option value="user">居民</option><option value="volunteer">志愿者</option><option value="admin">管理员</option>
              </select>
            </td>
            <td class="muted small">{{ u.phone || '—' }}</td>
            <td><span class="tag" :class="u.disabled ? 'rejected' : 'available'">{{ u.disabled ? '禁用' : '正常' }}</span></td>
            <td>
              <button v-if="u.id !== auth.user?.id" class="btn ghost sm" @click="toggle(u)">{{ u.disabled ? '启用' : '禁用' }}</button>
            </td>
          </tr>
        </tbody>
      </table>
      <EmptyState v-if="!list.length" text="暂无用户" />
    </div>
    <Pagination v-if="total > q.pageSize" v-model:page="q.page" :page-size="q.pageSize" :total="total" @update:page="load" />
  </div>
</template>
<script setup>
import { reactive, ref, onMounted } from 'vue'
import { Users } from '@/api'
import { useAuthStore } from '@/stores/auth'
import Pagination from '@/components/Pagination.vue'
import EmptyState from '@/components/EmptyState.vue'
const auth = useAuthStore()
const q = reactive({ page: 1, pageSize: 10 })
const list = ref([]), total = ref(0)
async function load() { const d = (await Users.list({ ...q })).data; list.value = d.list; total.value = d.total }
async function setRole(u, role) { try { await Users.update(u.id, { role }); load() } catch (e) { alert(e.message) } }
async function toggle(u) { try { await Users.update(u.id, { disabled: u.disabled ? false : true }); load() } catch (e) { alert(e.message) } }
onMounted(load)
</script>
