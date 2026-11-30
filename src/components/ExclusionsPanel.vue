<script setup lang="ts">
import { ref } from 'vue'
import { useStore } from '../store/useStore'
import { useLookups } from '../composables/useLookups'
import type { Plan } from '../core/types'

const emit = defineEmits<{
  preview: [plan: Plan]
}>()

const { state, plans } = useStore()
const { categoryName, recordTitle } = useLookups()
const picked = ref<Set<string>>(new Set())

function toggle(id: string) {
  if (picked.value.has(id)) {
    picked.value.delete(id)
  } else {
    picked.value.add(id)
  }
  picked.value = new Set(picked.value)
}

function askUnexclude() {
  if (picked.value.size === 0) {
    return
  }
  emit('preview', plans.unexclude([...picked.value]))
  picked.value = new Set()
}
</script>

<template>
  <div class="stack">
    <div class="toolbar">
      <button class="primary" :disabled="!picked.size" @click="askUnexclude">
        解除所选排除项（{{ picked.size }}）
      </button>
      <span class="muted">
        排除项会立即移除对应归类，并阻止规则再次写入；解除排除不会自动补跑历史规则，需要手动执行规则。
      </span>
    </div>

    <table v-if="state.exclusions.length">
      <thead>
        <tr>
          <th style="width: 36px"></th>
          <th>记录</th>
          <th>被排除分类</th>
          <th>原因</th>
          <th>加入时间</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="exclusion in state.exclusions" :key="exclusion.id">
          <td>
            <input type="checkbox" :checked="picked.has(exclusion.id)" @change="toggle(exclusion.id)" />
          </td>
          <td>
            <div>{{ recordTitle(exclusion.recordId) }}</div>
            <div class="muted">{{ exclusion.recordId }}</div>
          </td>
          <td>{{ categoryName(exclusion.categoryId) }}</td>
          <td>{{ exclusion.reason || '—' }}</td>
          <td class="muted">{{ new Date(exclusion.createdAt).toLocaleString('zh-CN') }}</td>
        </tr>
      </tbody>
    </table>
    <div v-else class="empty">当前没有排除项</div>
  </div>
</template>
