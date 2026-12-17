<template>
  <span class="tag" :class="status">{{ label }}</span>
</template>
<script setup>
import { computed } from 'vue'
import { STATUS, APP_STATUS, TYPE } from '@/utils/labels'
const props = defineProps({ status: { type: String, default: '' } })
const label = computed(() => STATUS[props.status] || APP_STATUS[props.status] || TYPE[props.status] || props.status)
</script>
