<template>
  <div class="pw-field">
    <input
      :value="modelValue"
      :type="show ? 'text' : 'password'"
      :placeholder="placeholder"
      :autocomplete="autocomplete"
      @input="$emit('update:modelValue', $event.target.value)"
    />
    <button
      type="button"
      class="pw-toggle"
      :aria-label="show ? '隐藏密码' : '显示密码'"
      :title="show ? '隐藏密码' : '显示密码'"
      :aria-pressed="show"
      @click="show = !show"
    >
      <svg v-if="show" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M2 12s3.6-6.2 10-6.2S22 12 22 12s-3.6 6.2-10 6.2S2 12 2 12z" />
        <circle cx="12" cy="12" r="2.8" />
      </svg>
      <svg v-else viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M3 3l18 18" />
        <path d="M10.6 6A10.6 10.6 0 0 1 12 5.8c6.4 0 10 6.2 10 6.2a17.4 17.4 0 0 1-3.3 3.8" />
        <path d="M6.3 7.5C3.7 9.3 2 12 2 12s3.6 6.2 10 6.2c1.5 0 2.9-.3 4.1-.9" />
        <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
      </svg>
    </button>
  </div>
</template>
<script setup>
import { ref } from 'vue'
defineProps({
  modelValue: { type: String, default: '' },
  placeholder: { type: String, default: '请输入密码' },
  autocomplete: { type: String, default: 'current-password' }
})
defineEmits(['update:modelValue'])
const show = ref(false)
</script>
