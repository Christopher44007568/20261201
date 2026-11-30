<script setup lang="ts">
import type { FactStateKey } from '../lib/types'

withDefaults(
  defineProps<{
    state: FactStateKey
    label?: string
    compact?: boolean
  }>(),
  {
    label: '',
    compact: false,
  },
)

const labels: Record<FactStateKey, string> = {
  ready: '可复审',
  review: '待核',
  missing: '缺引用',
  invalid: '失效',
}
</script>

<template>
  <span class="status-pill" :class="[`status-${state}`, { compact }]">
    <i />
    {{ label || labels[state] }}
  </span>
</template>
