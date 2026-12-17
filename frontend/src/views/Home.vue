<template>
  <div>
    <!-- 未登录访客：提示登录（登录后自动进入实名认证） -->
    <div v-if="!auth.isLoggedIn" class="login-bar">
      <span>👋 游客你好！浏览内容无需登录，但发帖、评论、登记救助需要账号并实名认证</span>
      <div class="login-bar-btns">
        <router-link to="/login" class="btn sm">登录</router-link>
        <router-link to="/register" class="btn sm ghost">注册账号</router-link>
      </div>
    </div>
    <!-- 已登录未实名：轻提示 -->
    <div v-else-if="!auth.verified" class="login-bar warn">
      <span>🛡️ 你还没有完成实名认证，完成后可发帖、评论、登记救助</span>
      <router-link to="/verify" class="btn sm">去实名</router-link>
    </div>

    <div class="hero">
      <span class="hero-ico">🐾</span>
      <div>
        <h2>毛孩之家 · 流浪宠物救助与领养</h2>
        <p>路上遇到的流浪猫狗，拍下来、发出来——志愿者会去救助，好心人会把它们带回家。</p>
      </div>
      <div class="hero-cta">
        <router-link to="/community" class="btn ghost">🐱 进入社区</router-link>
        <router-link to="/rescues/new" class="btn">📣 登记救助</router-link>
      </div>
    </div>

    <div class="toolbar">
      <input v-model="q.keyword" placeholder="搜索名称 / 地点 / 描述" style="max-width:260px" @keyup.enter="search" />
      <select v-model="q.type" style="max-width:120px" @change="search">
        <option value="">全部类型</option><option value="cat">猫</option><option value="dog">狗</option><option value="other">其他</option>
      </select>
      <select v-model="q.status" style="max-width:140px" @change="search">
        <option value="">全部状态</option>
        <option value="observed">待救助</option><option value="rescuing">救助中</option>
        <option value="available">待领养</option><option value="adopted">已领养</option>
      </select>
      <button class="btn" @click="search">查询</button>
    </div>

    <div v-if="loading" class="empty">加载中...</div>
    <EmptyState v-else-if="!list.length" text="没有符合条件的动物" />
    <div v-else class="grid">
      <AnimalCard v-for="a in list" :key="a.id" :animal="a" />
    </div>
    <Pagination v-if="total > q.pageSize" v-model:page="q.page" :page-size="q.pageSize" :total="total" />
  </div>
</template>
<script setup>
import { reactive, ref, onMounted } from 'vue'
import { Animals } from '@/api'
import AnimalCard from '@/components/AnimalCard.vue'
import Pagination from '@/components/Pagination.vue'
import EmptyState from '@/components/EmptyState.vue'
import { toast } from '@/utils/toast'
import { useAuthStore } from '@/stores/auth'
const auth = useAuthStore()
const q = reactive({ keyword: '', type: '', status: '', page: 1, pageSize: 9 })
const list = ref([]), total = ref(0), loading = ref(true)
async function load() {
  loading.value = true
  try {
    const d = (await Animals.list({ ...q, keyword: q.keyword || undefined, type: q.type || undefined, status: q.status || undefined })).data
    list.value = d.list; total.value = d.total
  } catch (e) { toast(e.message) } finally { loading.value = false }
}
function search() { q.page = 1; load() }
onMounted(load)
</script>
