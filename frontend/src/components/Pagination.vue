<template>
  <div class="pager">
    <button :disabled="page <= 1" @click="go(page - 1)">上一页</button>
    <span class="info">第 {{ page }} / {{ pages }} 页 · 共 {{ total }} 条</span>
    <button :disabled="page >= pages" @click="go(page + 1)">下一页</button>
  </div>
</template>
<script setup>
import { computed } from 'vue'
const props = defineProps({ page: Number, pageSize: Number, total: Number })
const emit = defineEmits(['update:page'])
const pages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))
function go(p) { emit('update:page', p) }
</script>
