<script setup lang="ts">
import { ref } from 'vue'
import { useStore } from '../store/useStore'
import { useLookups } from '../composables/useLookups'
import type { Plan } from '../core/types'

const emit = defineEmits<{
  preview: [plan: Plan]
}>()

const { state, plans } = useStore()
const { categoryName, categoryColor, recordTitle } = useLookups()
const chosen = ref<Record<string, string>>({})

function choose(conflictId: string, categoryId: string) {
  chosen.value[conflictId] = categoryId
}

function askResolve(conflictId: string) {
  const categoryId = chosen.value[conflictId]
  if (!categoryId) {
    return
  }
  emit('preview', plans.resolveConflict(conflictId, categoryId))
}
</script>

<template>
  <div class="stack">
    <p class="muted">
      当同一记录被两条启用规则匹配到不同分类时，系统不会自动任选其一，而是把所有候选分类登记到冲突队列。
      手工归类不产生冲突，可直接覆盖决策。
    </p>

    <table v-if="state.conflicts.length">
      <thead>
        <tr>
          <th>记录</th>
          <th>候选分类 / 来源规则</th>
          <th>状态</th>
          <th>处理</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="conflict in state.conflicts" :key="conflict.id">
          <td>
            <div>{{ recordTitle(conflict.recordId) }}</div>
            <div class="muted">{{ conflict.recordId }}</div>
          </td>
          <td>
            <div
              v-for="candidate in conflict.candidates"
              :key="candidate.ruleId + candidate.categoryId"
              class="inline-actions"
              style="margin-bottom: 4px"
            >
              <span class="chip" :style="{ background: categoryColor(candidate.categoryId) }">
                {{ categoryName(candidate.categoryId) }}
              </span>
              <span class="muted">来自规则：{{ candidate.ruleName }}</span>
            </div>
          </td>
          <td>
            <span v-if="conflict.status === 'pending'" class="badge-conflict">待处理</span>
            <span v-else class="chip" :style="{ background: categoryColor(conflict.resolvedCategoryId!) }">
              已选：{{ categoryName(conflict.resolvedCategoryId!) }}
            </span>
          </td>
          <td>
            <div v-if="conflict.status === 'pending'" class="inline-actions">
              <select
                :value="chosen[conflict.id] ?? ''"
                @change="choose(conflict.id, ($event.target as HTMLSelectElement).value)"
              >
                <option value="" disabled>选择保留分类…</option>
                <option
                  v-for="candidate in conflict.candidates"
                  :key="candidate.categoryId"
                  :value="candidate.categoryId"
                >
                  {{ categoryName(candidate.categoryId) }}
                </option>
              </select>
              <button
                class="primary"
                :disabled="!chosen[conflict.id]"
                @click="askResolve(conflict.id)"
              >
                解决冲突
              </button>
            </div>
            <span v-else class="muted">可在“批次与撤销”中撤销该处理</span>
          </td>
        </tr>
      </tbody>
    </table>
    <div v-else class="empty">当前没有冲突记录</div>
  </div>
</template>
